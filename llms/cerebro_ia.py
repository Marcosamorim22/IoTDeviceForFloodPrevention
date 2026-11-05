import os
import json
import time
import numpy as np
import pandas as pd
import paho.mqtt.client as mqtt
import ollama
import firebase_admin
from dotenv import load_dotenv
from firebase_admin import credentials, messaging
from supabase import create_client
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import LSTM, Dense

load_dotenv()

# ==========================================
# CONFIGURAÇÕES (tudo vem do .env)
# ==========================================
MQTT_BROKER = os.environ["MQTT_BROKER"]
MQTT_PORT = int(os.getenv("MQTT_PORT", "8883"))
MQTT_USER = os.environ["MQTT_USER"]
MQTT_PASS = os.environ["MQTT_PASS"]

# Tópicos por sensor: sensor/<id>/medicao | social | previsao
# O tópico antigo "sensor/rua/medicao" continua funcionando (id = "rua").
TOPIC_MEDICAO = "sensor/+/medicao"
TOPIC_SOCIAL = "sensor/+/social"

MODELO_OLLAMA = os.getenv("MODELO_OLLAMA", "llama3.2")

# Ajuste para os limiares reais do seu dashboard
LIMIAR_CRITICO_CM = float(os.getenv("LIMIAR_CRITICO_CM", "30"))
COOLDOWN_PUSH_S = int(os.getenv("COOLDOWN_PUSH_S", "600"))  # evita spam de notificação

supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])
firebase_admin.initialize_app(credentials.Certificate(os.environ["FIREBASE_CREDENTIALS"]))

# Estado por sensor
situacoes = {}
ultimo_push = {}


def situacao(sensor_id):
    return situacoes.setdefault(
        sensor_id, {"nivel_agua_cm": 0.0, "velocidade": 0.0, "nota_social": 0}
    )


print("Construindo o modelo LSTM...")
modelo_lstm = Sequential()
modelo_lstm.add(LSTM(50, activation="relu", input_shape=(1, 3)))
modelo_lstm.add(Dense(1))
modelo_lstm.compile(optimizer="adam", loss="mse")

try:
    print("Carregando histórico para treinamento...")
    df_treino = pd.read_csv("historico_enchentes.csv")
    X_treino = df_treino[["nivel_agua_cm", "velocidade", "nota_social"]].values
    Y_treino = df_treino["nivel_agua_cm"].shift(-3).values
    X_treino = X_treino[:-3]
    Y_treino = Y_treino[:-3]
    X_treino = X_treino.reshape((X_treino.shape[0], 1, X_treino.shape[1]))
    print("Treinando a IA...")
    modelo_lstm.fit(X_treino, Y_treino, epochs=10, batch_size=32, verbose=0)
    print("Treinamento concluído!")
except FileNotFoundError:
    print("AVISO: historico_enchentes.csv não encontrado. LSTM sem treinamento.")


def publicar_previsao(client, sensor_id, previsao_futura):
    s = situacao(sensor_id)
    payload = {
        "timestamp": pd.Timestamp.now().isoformat(),
        "nivel_atual_cm": s["nivel_agua_cm"],
        "previsao_15min_cm": float(previsao_futura),
        "velocidade": s["velocidade"],
    }
    topico = f"sensor/{sensor_id}/previsao"
    client.publish(topico, json.dumps(payload))
    print(f">>> Previsão publicada em '{topico}': {payload}")


def gerar_alerta_llm(sensor_id, previsao_futura):
    s = situacao(sensor_id)
    prompt_sistema = (
        "Você é o módulo emissor de alertas técnicos da Defesa Civil. "
        "Escreva um alerta curto (máximo 2 frases) direcionado à população, com base "
        "exclusivamente nos dados numéricos fornecidos. Seja objetivo, direto e claro. "
        "Não invente números que não foram passados."
    )
    prompt_usuario = (
        f"Dados atuais do sensor:\n"
        f"- Nível da Água: {s['nivel_agua_cm']} cm\n"
        f"- Velocidade de subida: {s['velocidade']} cm/min\n"
        f"- Índice de engajamento social de risco (0 a 10): {s['nota_social']}\n"
        f"- Modelo Preditivo LSTM (15 min): {previsao_futura:.1f} cm."
    )
    try:
        resposta = ollama.chat(
            model=MODELO_OLLAMA,
            messages=[
                {"role": "system", "content": prompt_sistema},
                {"role": "user", "content": prompt_usuario},
            ],
        )
        return resposta["message"]["content"].strip()
    except Exception as e:
        print(f"Erro ao gerar alerta com Ollama: {e}")
        return (
            f"Risco de alagamento: nível em {s['nivel_agua_cm']:.0f} cm, "
            f"previsão de {previsao_futura:.0f} cm em 15 min."
        )


def enviar_push(sensor_id, nivel, mensagem):
    """Push para o tópico FCM do sensor. O app assina esse tópico ao entrar no raio de 500 m."""
    titulo = "ALERTA CRÍTICO de alagamento" if nivel == "critico" else "Atenção: risco de alagamento"
    msg = messaging.Message(
        topic=f"sensor_{sensor_id}",
        notification=messaging.Notification(title=titulo, body=mensagem[:200]),
        data={"sensor_id": sensor_id, "nivel": nivel},
        android=messaging.AndroidConfig(
            priority="high",
            notification=messaging.AndroidNotification(channel_id="alertas"),
        ),
    )
    try:
        messaging.send(msg)
        print(f">>> Push enviado para sensor_{sensor_id}")
    except Exception as e:
        print(f"Erro ao enviar push: {e}")


def registrar_alerta(sensor_id, nivel, mensagem, previsao):
    try:
        supabase.table("alertas").insert(
            {
                "sensor_id": sensor_id,
                "nivel": nivel,
                "mensagem": mensagem,
                "previsao_15min_cm": float(previsao),
            }
        ).execute()
    except Exception as e:
        print(f"Erro ao gravar alerta no Supabase: {e}")


def on_message(client, userdata, msg):
    partes = msg.topic.split("/")
    if len(partes) != 3:
        return
    sensor_id, tipo = partes[1], partes[2]
    carga = msg.payload.decode()
    print(f"[{msg.topic}] -> {carga}")
    s = situacao(sensor_id)

    try:
        if tipo == "medicao":
            dados = json.loads(carga)
            if not isinstance(dados, dict):  # firmware antigo pode mandar número puro
                return
            s["nivel_agua_cm"] = float(dados["nivel_agua"])
            s["velocidade"] = float(dados["velocidade"])
        elif tipo == "social":
            try:
                dados = json.loads(carga)
                s["nota_social"] = int(dados["nota"] if isinstance(dados, dict) else dados)
            except (json.JSONDecodeError, KeyError, TypeError):
                s["nota_social"] = int(carga)
        else:
            return
    except (ValueError, KeyError) as e:
        print(f"Payload inválido em {msg.topic}: {e}")
        return

    if s["velocidade"] > 1.0 or s["nota_social"] >= 6:
        entrada = np.array([[[s["nivel_agua_cm"], s["velocidade"], s["nota_social"]]]])
        previsao = modelo_lstm.predict(entrada, verbose=0)[0][0]
        print(f">>> [{sensor_id}] Previsão LSTM (15 min): {previsao:.1f} cm")
        publicar_previsao(client, sensor_id, previsao)

        agora = time.time()
        if agora - ultimo_push.get(sensor_id, 0) >= COOLDOWN_PUSH_S:
            nivel = "critico" if (s["nota_social"] >= 7 or previsao >= LIMIAR_CRITICO_CM) else "atencao"
            mensagem = gerar_alerta_llm(sensor_id, previsao)
            print(f"\n📢 ALERTA [{sensor_id}] ({nivel}): {mensagem}\n")
            registrar_alerta(sensor_id, nivel, mensagem, previsao)
            enviar_push(sensor_id, nivel, mensagem)
            ultimo_push[sensor_id] = agora

        s["nota_social"] = 0


client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="cerebro_ia_subscriber")
client.tls_set()
client.username_pw_set(MQTT_USER, MQTT_PASS)
client.on_message = on_message

client.connect(MQTT_BROKER, MQTT_PORT)
client.subscribe(TOPIC_MEDICAO)
client.subscribe(TOPIC_SOCIAL)

print("Cérebro Preditivo ONLINE (multi-sensor) e escutando a cidade...")
client.loop_forever()
