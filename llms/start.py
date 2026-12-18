"""
Prepara o ambiente e roda todos os serviços da pasta llms com um único comando:

    python rodar_tudo.py        (Linux/macOS: python3 rodar_tudo.py)

Etapas:
  1. confere o .env e a chave do Firebase
  2. cria o ambiente virtual (.venv) e instala as dependências
  3. inicia o Ollama (se preciso) e baixa o modelo (se preciso)
  4. gera o histórico de treino, caso o CSV não exista
  5. roda ponte_supabase.py, worker_relatos.py e cerebro_ia.py juntos

Ctrl+C encerra tudo.
"""
import hashlib
import os
import shutil
import signal
import subprocess
import sys
import threading
import time
from pathlib import Path

PASTA = Path(__file__).resolve().parent
VENV = PASTA / ".venv"
PYTHON_VENV = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
ARQUIVO_ENV = PASTA / ".env"

SERVICOS = {
    "ponte": "ponte_supabase.py",
    "worker": "worker_relatos.py",
    "cerebro": "cerebro_ia.py",
}

# Além do requirements-novos.txt
PACOTES_EXTRAS = ["tensorflow", "numpy", "pandas", "paho-mqtt>=2", "ollama"]

MODELO_ENV = """\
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
"""

OBRIGATORIAS = [
    "MQTT_BROKER",
    "MQTT_USER",
    "MQTT_PASS",
    "SUPABASE_URL",
    "SUPABASE_SERVICE_KEY",
    "FIREBASE_CREDENTIALS",
]


def log(mensagem):
    print(f"[rodar_tudo] {mensagem}", flush=True)


def erro(mensagem):
    sys.exit(f"[rodar_tudo] ERRO: {mensagem}")


def ler_env():
    valores = {}
    for linha in ARQUIVO_ENV.read_text(encoding="utf-8-sig").splitlines():
        linha = linha.strip()
        if not linha or linha.startswith("#") or "=" not in linha:
            continue
        chave, valor = linha.split("=", 1)
        valores[chave.strip()] = valor.strip().strip("\"'")
    return valores


def conferir_configuracao():
    if not ARQUIVO_ENV.exists():
        ARQUIVO_ENV.write_text(MODELO_ENV, encoding="utf-8")
        erro(f"criei um modelo em {ARQUIVO_ENV}. Preencha com seus dados e rode de novo.")

    # variáveis já definidas no terminal têm prioridade, como no load_dotenv
    config = {**ler_env(), **os.environ}

    exemplos = dict(l.split("=", 1) for l in MODELO_ENV.splitlines() if "=" in l)
    pendentes = [
        c for c in OBRIGATORIAS
        if not config.get(c)
        or (c != "FIREBASE_CREDENTIALS" and config[c] == exemplos[c])
    ]
    if pendentes:
        erro(f"preencha no .env: {', '.join(pendentes)}")

    chave = Path(config["FIREBASE_CREDENTIALS"])
    if not (PASTA / chave).is_file():
        erro(
            f"chave do Firebase não encontrada em {PASTA / chave}.\n"
            "Gere em: Console do Firebase > Configurações do projeto > Contas de serviço."
        )
    return config


def preparar_venv():
    if not PYTHON_VENV.exists():
        if not (3, 10) <= sys.version_info[:2] <= (3, 13):
            erro(
                f"Python {sys.version.split()[0]} pode não ter TensorFlow. "
                "Use o Python 3.11 (ex.: py -3.11 rodar_tudo.py ou python3.11 rodar_tudo.py)."
            )
        log("Criando ambiente virtual...")
        if subprocess.run([sys.executable, "-m", "venv", str(VENV)]).returncode != 0:
            shutil.rmtree(VENV, ignore_errors=True)
            erro("não consegui criar o .venv (no Ubuntu/Debian: sudo apt install python3-venv).")

    requisitos = PASTA / "requirements-novos.txt"
    # só reinstala se a lista de dependências mudar
    assinatura = hashlib.sha256(
        requisitos.read_bytes() + " ".join(PACOTES_EXTRAS).encode()
    ).hexdigest()
    marcador = VENV / ".dependencias_ok"
    if marcador.exists() and marcador.read_text() == assinatura:
        return

    log("Instalando dependências (na primeira vez demora alguns minutos)...")
    comando = [str(PYTHON_VENV), "-m", "pip", "install", "-r", str(requisitos), *PACOTES_EXTRAS]
    if subprocess.run(comando).returncode != 0:
        erro("falha ao instalar as dependências (veja as mensagens do pip acima).")
    marcador.write_text(assinatura)


def ollama_respondendo():
    return subprocess.run(["ollama", "list"], capture_output=True).returncode == 0


def preparar_ollama(modelo):
    """Retorna o processo do Ollama se foi este script que o iniciou."""
    if not shutil.which("ollama"):
        erro("Ollama não encontrado. Instale em https://ollama.com/download")

    servidor = None
    if not ollama_respondendo():
        log("Iniciando o Ollama...")
        servidor = subprocess.Popen(
            ["ollama", "serve"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
        )
        for _ in range(30):
            time.sleep(1)
            if ollama_respondendo():
                break
        else:
            servidor.terminate()
            erro("o Ollama não respondeu em 30 segundos.")

    # 'ollama show' falha quando o modelo ainda não foi baixado
    if subprocess.run(["ollama", "show", modelo], capture_output=True).returncode != 0:
        log(f"Baixando o modelo {modelo}...")
        if subprocess.run(["ollama", "pull", modelo]).returncode != 0:
            if servidor:
                servidor.terminate()
            erro(f"não consegui baixar o modelo {modelo}.")
    return servidor


def repassar_saida(nome, processo):
    for linha in processo.stdout:
        print(f"[{nome:^7}] {linha.rstrip()}", flush=True)


def rodar_servicos():
    ambiente = {**os.environ, "PYTHONUNBUFFERED": "1", "PYTHONUTF8": "1"}
    # grupo separado: o Ctrl+C chega só aqui e este script encerra os filhos
    if os.name == "nt":
        isolamento = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP}
    else:
        isolamento = {"start_new_session": True}

    processos = {}
    try:
        for nome, arquivo in SERVICOS.items():
            processos[nome] = subprocess.Popen(
                [str(PYTHON_VENV), arquivo],
                cwd=PASTA,
                env=ambiente,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                encoding="utf-8",
                errors="replace",
                **isolamento,
            )
            threading.Thread(
                target=repassar_saida, args=(nome, processos[nome]), daemon=True
            ).start()
        log("Serviços iniciados. Ctrl+C para encerrar.")

        while True:
            for nome, processo in processos.items():
                if processo.poll() is not None:
                    time.sleep(0.5)  # deixa o restante do log aparecer
                    log(f"'{nome}' parou (código {processo.returncode}). Encerrando os demais.")
                    return 1
            time.sleep(0.5)
    except KeyboardInterrupt:
        log("Encerrando...")
        return 0
    finally:
        for processo in processos.values():
            if processo.poll() is None:
                processo.terminate()
        for processo in processos.values():
            try:
                processo.wait(timeout=10)
            except subprocess.TimeoutExpired:
                processo.kill()


def interromper(*_):
    raise KeyboardInterrupt


def main():
    # 'kill' (SIGTERM) deve encerrar tudo do mesmo jeito que o Ctrl+C
    signal.signal(signal.SIGTERM, interromper)

    config = conferir_configuracao()
    preparar_venv()
    servidor = preparar_ollama(config.get("MODELO_OLLAMA") or "llama3.2")
    try:
        if not (PASTA / "historico_enchentes.csv").exists():
            log("Gerando o histórico de treino...")
            subprocess.run([str(PYTHON_VENV), "gerador_dados.py"], cwd=PASTA, check=True)
        return rodar_servicos()
    finally:
        if servidor:
            servidor.terminate()


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit("\n[rodar_tudo] Interrompido.")