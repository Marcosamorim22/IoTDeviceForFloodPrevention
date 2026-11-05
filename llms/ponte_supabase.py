"""
Ponte MQTT -> Supabase.
Grava cada medição recebida em sensor/<id>/medicao na tabela 'leituras',
agora com a coluna sensor_id. O tópico antigo sensor/rua/medicao continua valendo (id = 'rua').
"""
import os
import json
import paho.mqtt.client as mqtt
from dotenv import load_dotenv
from supabase import create_client

load_dotenv()

MQTT_BROKER = os.environ["MQTT_BROKER"]
MQTT_PORT = int(os.getenv("MQTT_PORT", "8883"))
MQTT_USER = os.environ["MQTT_USER"]
MQTT_PASS = os.environ["MQTT_PASS"]

supabase = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_KEY"])


def on_message(client, userdata, msg):
    partes = msg.topic.split("/")
    if len(partes) != 3:
        return
    sensor_id = partes[1]

    try:
        payload = json.loads(msg.payload.decode())
        if not isinstance(payload, dict):
            return  # firmware antigo pode mandar número puro
        supabase.table("leituras").insert({
            "sensor_id": sensor_id,
            "nivel_agua": payload["nivel_agua"],
            "velocidade": payload["velocidade"],
        }).execute()
        print(f"Gravado [{sensor_id}]:", payload)
    except Exception as e:
        # inclui sensor_id que ainda não existe na tabela 'sensores' (cadastre-o primeiro)
        print(f"Erro ao gravar leitura de '{sensor_id}': {e}")


client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="ponte_supabase")
client.username_pw_set(MQTT_USER, MQTT_PASS)
client.tls_set()
client.on_message = on_message
client.connect(MQTT_BROKER, MQTT_PORT)
client.subscribe("sensor/+/medicao")
print("Aguardando mensagens MQTT...")
client.loop_forever()
