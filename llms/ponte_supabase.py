"""
Ponte MQTT -> Supabase.

Grava cada medição recebida em sensor/<id>/medicao na tabela 'leituras'
(colunas: sensor_id, nivel_agua, velocidade, bateria, tensao_bateria).
O tópico antigo sensor/rua/medicao continua valendo (id = 'rua').
"""
import os
import json
import paho.mqtt.client as mqtt
from dotenv import load_dotenv
from supabase import create_client
import uuid

load_dotenv()

MQTT_BROKER = os.environ["MQTT_BROKER"]
MQTT_PORT = int(os.getenv("MQTT_PORT", "8883"))
MQTT_USER = os.environ["MQTT_USER"]
MQTT_PASS = os.environ["MQTT_PASS"]
TOPICO = "sensor/+/medicao"

supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])


def on_connect(client, userdata, flags, reason_code, properties):
    print("Conexão MQTT:", reason_code)
    if not reason_code.is_failure:
        # Inscrever aqui garante a reinscrição após cada reconexão
        client.subscribe(TOPICO)
        print("Inscrito em", TOPICO)


def on_disconnect(client, userdata, flags, reason_code, properties):
    print("MQTT desconectado:", reason_code, "(reconectando automaticamente)")


def on_message(client, userdata, msg):
    texto = msg.payload.decode(errors="replace")
    print("Recebido:", msg.topic, texto)

    partes = msg.topic.split("/")
    if len(partes) != 3:
        return
    sensor_id = partes[1]

    try:
        payload = json.loads(texto)
        if not isinstance(payload, dict):
            print("Ignorado: payload não é um objeto JSON")
            return

        supabase.table("leituras").insert({
            "sensor_id": sensor_id,
            "nivel_agua": payload["nivel_agua"],
            "velocidade": payload["velocidade"],
            "bateria": payload.get("bateria"),
            "tensao_bateria": payload.get("tensao_bateria"),
        }).execute()
        print(f"Gravado [{sensor_id}]:", payload)
    except Exception as e:
        print(f"Erro ao gravar leitura de '{sensor_id}': {e}")


client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"ponte_supabase_{uuid.uuid4().hex[:6]}")
client.username_pw_set(MQTT_USER, MQTT_PASS)
client.tls_set()
client.on_connect = on_connect
client.on_disconnect = on_disconnect
client.on_message = on_message

print(f"Conectando a {MQTT_BROKER}:{MQTT_PORT} como '{MQTT_USER}'...")
client.connect(MQTT_BROKER, MQTT_PORT, keepalive=60)
client.loop_forever(retry_first_connection=True)