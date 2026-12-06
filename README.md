# Monitor de Alagamento Urbano

Sistema híbrido de monitoramento de alagamentos que combina um sensor IoT de baixo custo, relatos da população analisados por LLM, previsão com rede LSTM, painel web e aplicativo Android com alertas por proximidade.

## Resumo

As inundações recorrentes na cidade do Recife representam desafios críticos com severos impactos socioeconômicos e ambientais, tornando o monitoramento contínuo e a implementação de ações preventivas essenciais. Este trabalho propõe um sistema de monitoramento híbrido que integra dispositivos IoT de baixo custo, baseados em sensores ultrassônicos, ao engajamento ativo da população. A inovação da proposta reside na utilização de Modelos de Linguagem de Grande Escala (LLMs) para processar relatos dos cidadãos, convertendo percepções informais em dados estruturados de risco e geolocalização. Essa abordagem une a telemetria física à inteligência social, utilizando a participação comunitária para validar e elevar a qualidade dos dados coletados pelos sensores. O sistema é complementado por uma aplicação web distribuída para visualização em tempo real. Os resultados esperados incluem o fortalecimento da resiliência urbana em Recife e a criação de um modelo de gestão de desastres mais ágil, democrático e fundamentado na colaboração entre tecnologia e sociedade.

## Baixar o aplicativo (Android)

📲 **[Baixar o APK mais recente](https://github.com/Marcosamorim22/IoTDeviceForFloodPrevention/releases/latest/download/monitor-alagamento.apk)**

1. Abra o link no celular Android e baixe o arquivo.
2. Toque no arquivo e, se o Android pedir, permita a instalação de apps dessa fonte.
3. No app, abra **Ajustes > Ativar alertas por proximidade**, aceite as notificações e permita a localização **"o tempo todo"**.

## Arquitetura

<!-- Inserir aqui o diagrama de arquitetura -->

## Estrutura do projeto

| Caminho | Conteúdo |
|---|---|
| `src/main.cpp`, `platformio.ini` | Firmware do ESP32 |
| `llms/ponte_supabase.py` | Grava as medições do MQTT no Supabase |
| `llms/worker_relatos.py` | Dá nota de risco (0 a 10) aos relatos enviados pelo app |
| `llms/cerebro_ia.py` | Previsão LSTM, texto do alerta e notificação push |
| `llms/gerador_dados.py` | Gera o histórico sintético usado no treino |
| `app/` | Aplicativo (React Native + Expo) |
| `dashboard/` | Painel web (React) |

## Funcionalidades

### Sensor (ESP32)
- Mediana de 5 leituras e filtro de Kalman para reduzir ruído.
- Cálculo da velocidade de subida da água (cm/min).
- Deep sleep de 5 a 15 segundos: quanto mais rápida a variação, menor o sono.
- Modo ativo quando a variação é de 1 cm/min ou mais, publicando a cada 2 segundos.

### Inteligência
- O Ollama (`llama3.2` por padrão) classifica os últimos relatos de cada aparelho.
- A LSTM estima o nível da água em 15 minutos a partir de nível, velocidade e nota social. Ela é treinada a cada inicialização com dados **sintéticos**.
- A previsão é acionada quando a velocidade passa de 1 cm/min ou a nota social é 6 ou mais.
- O alerta é **crítico** se a nota social for 7 ou mais, ou se a previsão atingir `LIMIAR_CRITICO_CM` (30 cm por padrão). Caso contrário, é de **atenção**.
- Há um intervalo mínimo de 10 minutos entre alertas do mesmo sensor.

### Aplicativo
- **Sensores:** nível, velocidade, tendência, pico e gráfico, atualizados a cada 5 segundos.
- **Alertas:** os 50 alertas mais recentes.
- **Relatar:** envio de relato de até 500 caracteres, com intervalo de 30 segundos.
- **Ajustes:** alertas por proximidade. Ao entrar no raio de um sensor (500 m por padrão), o app assina o tópico de notificações dele, e cancela ao sair. As coordenadas do usuário não são enviadas ao servidor do projeto, e os relatos levam apenas um identificador anônimo do aparelho.

### Dashboard web
- Nível em tempo real, histórico, previsão LSTM, orientação para pedestres e veículos e mapa.

### Faixas de risco

| Nível da água | Classificação |
|---|---|
| até 10 cm | Seguro |
| acima de 10 e abaixo de 30 cm | Atenção |
| a partir de 30 cm | Crítico |

## Pré-requisitos

- Git, VS Code e a extensão PlatformIO IDE
- Python 3.11
- Node.js (versão LTS recente) e npm
- [Ollama](https://ollama.com/download)
- Contas no [Supabase](https://supabase.com), no [Firebase](https://console.firebase.google.com) e em um broker MQTT com TLS (por exemplo, HiveMQ Cloud)
- Celular Android e Android Studio (ou conta no Expo, para compilar na nuvem)
- ESP32 e sensor ultrassônico com pinos Trig e Echo

## Instalação

### 1. Clonar o repositório

```bash
git clone https://github.com/Marcosamorim22/IoTDeviceForFloodPrevention.git
cd IoTDeviceForFloodPrevention
git checkout App
```

### 2. Configurar o Supabase

O código espera as tabelas abaixo. O script foi deduzido a partir do código: se o seu projeto já tem as tabelas, apenas compare.

<details>
<summary>Script SQL de referência</summary>

```sql
create table sensores (
  id text primary key,
  nome text not null,
  latitude double precision not null,
  longitude double precision not null,
  raio_m integer default 500,
  ativo boolean default true
);

create table leituras (
  id bigint generated always as identity primary key,
  sensor_id text not null references sensores(id),
  nivel_agua numeric not null,
  velocidade numeric,
  created_at timestamptz default now()
);

create table relatos (
  id bigint generated always as identity primary key,
  sensor_id text not null references sensores(id),
  device_id text not null,
  texto text not null check (char_length(texto) <= 500),
  nota_risco integer,
  processado boolean not null default false,
  criado_em timestamptz default now()
);

create table alertas (
  id bigint generated always as identity primary key,
  sensor_id text not null references sensores(id),
  nivel text not null,
  mensagem text not null,
  previsao_15min_cm numeric,
  criado_em timestamptz default now()
);

alter table sensores enable row level security;
alter table leituras enable row level security;
alter table relatos  enable row level security;
alter table alertas  enable row level security;

create policy "leitura publica" on sensores for select to anon using (true);
create policy "leitura publica" on leituras for select to anon using (true);
create policy "leitura publica" on alertas  for select to anon using (true);
create policy "envio de relatos" on relatos for insert to anon
  with check (processado = false and nota_risco is null);

-- Sensor usado pelo firmware atual
insert into sensores (id, nome, latitude, longitude)
values ('rua', 'Estacionamento Centro de Informática', -8.056029, -34.951188);
```

</details>

### 3. Configurar o Firebase

1. Crie um projeto e adicione um app Android com o pacote `br.ufpe.floodmonitor`.
2. Baixe o `google-services.json` e salve em `app/google-services.json`.
3. Em **Configurações do projeto > Contas de serviço**, gere uma chave privada e salve como `llms/firebase-service-account.json`.

### 4. Gravar o firmware no ESP32

1. Ligações:

   | Sensor | ESP32 |
   |---|---|
   | VCC | 3V3 ou 5V, conforme o sensor |
   | GND | GND |
   | Trig | GPIO 18 |
   | Echo | GPIO 5 |

   > Se o pino Echo do sensor trabalhar em 5 V, use um divisor de tensão antes do GPIO.

2. Em `src/main.cpp`, preencha o nome e a senha do Wi-Fi e os dados do broker MQTT.
3. Ajuste `ALTURA_TOTAL_CM` para a distância entre o sensor e o chão (padrão: 200 cm).
4. Em `platformio.ini`, ajuste `upload_port` e `monitor_port` (padrão: `/dev/ttyUSB0`; no Windows, algo como `COM3`).
5. No PlatformIO, use **Build**, **Upload** e **Serial Monitor** (115200 baud).

> No Windows, se a placa não aparecer como porta COM, instale o [driver CP210x](https://www.silabs.com/software-and-tools/usb-to-uart-bridge-vcp-drivers?tab=downloads) e confira se o cabo USB transmite dados.

### 5. Rodar os serviços em Python

```bash
cd llms
python3 -m venv .venv
source .venv/bin/activate        # Windows (PowerShell): .\.venv\Scripts\Activate.ps1
pip install -r requirements-novos.txt tensorflow numpy pandas "paho-mqtt>=2" ollama
ollama pull llama3.2
```

Crie o arquivo `llms/.env`:

```env
MQTT_BROKER=seu-broker.exemplo.com
MQTT_PORT=8883
MQTT_USER=seu_usuario
MQTT_PASS=sua_senha

SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_SERVICE_KEY=sua_chave_secreta
FIREBASE_CREDENTIALS=firebase-service-account.json

# Opcionais
MODELO_OLLAMA=llama3.2
LIMIAR_CRITICO_CM=30
COOLDOWN_PUSH_S=600
```

Com o Ollama em execução, abra três terminais (todos em `llms/`, com o ambiente virtual ativado):

```bash
python ponte_supabase.py    # terminal 1
python worker_relatos.py    # terminal 2
python cerebro_ia.py        # terminal 3
```

### 6. Rodar o aplicativo

Crie o arquivo `app/.env`:

```env
EXPO_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=sua_chave_publishable
```

Com a depuração USB ativada no celular:

```bash
cd app
npm install
npx expo run:android
```

O app usa módulos nativos do Firebase, por isso **não funciona no Expo Go**.

Para gerar um APK na nuvem, ajuste as variáveis do perfil `preview` em `app/eas.json` e execute:

```bash
npm install -g eas-cli
eas build --profile preview --platform android
```

No app, abra **Ajustes > Ativar alertas por proximidade**, aceite as notificações e permita a localização **"o tempo todo"**.

### 7. Rodar o dashboard web

Configure o Supabase em `dashboard/src/supabaseCliente.js` e o MQTT (porta WebSocket, 8884 no HiveMQ Cloud) em `dashboard/src/FloodStreetDashboard.jsx`.

```bash
cd dashboard
npm install
npm start          # ambiente local
npm run deploy     # publica no GitHub Pages
```

Versão publicada: <https://marcosamorim22.github.io/IoTDeviceForFloodPrevention/>

## Tópicos MQTT

| Tópico | Publicado por | Exemplo |
|---|---|---|
| `sensor/<id>/medicao` | ESP32 | `{"nivel_agua": 25.0, "velocidade": 2.5}` |
| `sensor/<id>/social` | `worker_relatos.py` | `{"nota": 7}` |
| `sensor/<id>/previsao` | `cerebro_ia.py` | `{"nivel_atual_cm": 25.0, "previsao_15min_cm": 41.2, "velocidade": 2.5, "timestamp": "..."}` |

## Testar sem o sensor

Com os serviços rodando, simule uma medição usando o `mosquitto_pub`:

```bash
mosquitto_pub -h SEU_BROKER -p 8883 --capath /etc/ssl/certs \
  -u SEU_USUARIO -P SUA_SENHA \
  -t sensor/rua/medicao -m '{"nivel_agua": 25, "velocidade": 2.5}'
```

> Use um ambiente de testes: essa mensagem pode gerar um alerta real para os celulares inscritos.

## Limitações conhecidas

- O app e o dashboard ainda usam no código a faixa antiga, que mostra "Perigoso" acima de 30 cm e "Crítico" só acima de 60 cm. Falta ajustá-los para o limiar crítico de 30 cm.
- O firmware publica apenas como o sensor `rua`. Para outros sensores, altere o tópico no código e cadastre o `id` na tabela `sensores`.
- O dashboard web acompanha em tempo real somente o sensor `rua`, e o histórico inicial não filtra por sensor.
- A LSTM é treinada com dados sintéticos e ainda não foi validada neste repositório com dados reais.
- As notificações estão configuradas apenas para Android.
- O firmware não valida o certificado TLS do broker (`setInsecure()`).

## Segurança

- Nunca envie ao GitHub arquivos `.env`, a chave secreta do Supabase ou o `firebase-service-account.json`.
- Não deixe senhas de Wi-Fi e de MQTT escritas no código versionado.
- No app e no dashboard, use somente a chave *publishable* do Supabase, com Row Level Security ativado.
