import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import { supabase } from '../supabase';
import { getRisco, getTendencia, formatarData,
  idadeSegundos, formatarIdade, LIMITE_SEM_SINAL_S } from '../util';
import Sparkline from '../components/Sparkline';
import SensorChips from '../components/SensorChips';

// Cor do indicador de bateria: verde > 50%, amarelo > 20%, vermelho abaixo disso
function corBateria(pct) {
  if (pct == null) return undefined;
  if (pct > 50) return '#3B6D11';
  if (pct > 20) return '#854F0B';
  return '#A32D2D';
}

function Metrica({ rotulo, valor, unidade, cor }) {
  return (
    <View style={s.metrica}>
      <Text style={s.rotulo}>{rotulo}</Text>
      <Text style={[s.valor, cor && { color: cor }]}>
        {valor ?? '—'}
        {valor != null && unidade ? <Text style={s.unidade}> {unidade}</Text> : null}
      </Text>
    </View>
  );
}

export default function Sensores({ sensores, selecionado, onSelecionar }) {
  const { width } = useWindowDimensions();
  const [leituras, setLeituras] = useState([]);
  const [erro, setErro] = useState(null);
  const [agora, setAgora] = useState(Date.now());

  // Relógio próprio: a idade da leitura cresce mesmo sem dados novos ou sem internet
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const carregar = useCallback(async () => {
    if (!selecionado) return;
    const { data, error } = await supabase
      .from('leituras')
      .select('nivel_agua, velocidade, bateria, tensao_bateria, created_at')
      .eq('sensor_id', selecionado)
      .order('created_at', { ascending: false })
      .limit(60);
    if (error) {
      setErro('Não foi possível carregar as leituras.');
      return;
    }
    setErro(null);
    setLeituras((data ?? []).reverse());
  }, [selecionado]);

  useEffect(() => {
    setLeituras([]);
    carregar();
    const t = setInterval(carregar, 5000); // atualiza a cada 5 s
    return () => clearInterval(t);
  }, [carregar]);

  const niveis = leituras.map((l) => Number(l.nivel_agua));
  const ultima = leituras[leituras.length - 1];
  const nivel = ultima ? Number(ultima.nivel_agua) : null;
  const vel = ultima && ultima.velocidade != null ? Number(ultima.velocidade) : null;
  const bateria = ultima && ultima.bateria != null ? Number(ultima.bateria) : null;
  const tensaoBat = ultima && ultima.tensao_bateria != null ? Number(ultima.tensao_bateria) : null;
  const idade = ultima ? idadeSegundos(ultima.created_at, agora) : null;
  const semSinal = idade != null && idade > LIMITE_SEM_SINAL_S;
  // Dado velho não recebe rótulo de risco nem tendência: tudo fica cinza
  const risco = getRisco(semSinal ? null : nivel);
  const tend = getTendencia(semSinal ? null : vel);
  const pico = niveis.length ? Math.max(...niveis) : null;
  const nomeSensor = sensores.find((x) => x.id === selecionado)?.nome;

  return (
    <ScrollView contentContainerStyle={s.tela}>
      <Text style={s.titulo}>Sensores</Text>
      <SensorChips sensores={sensores} selecionado={selecionado} onSelecionar={onSelecionar} />

      {sensores.length === 0 && <Text style={s.vazio}>Nenhum sensor cadastrado.</Text>}
      {erro && <Text style={s.erro}>{erro}</Text>}

      {selecionado && (
        <>
          <View style={[s.banner, { backgroundColor: risco.bg }]}>
            <Text style={[s.bannerTxt, { color: risco.cor }]}>
              {nomeSensor}:{' '}
              {semSinal
                ? `Sem sinal há ${formatarIdade(idade)}. Dados desatualizados`
                : `${risco.label}${nivel != null ? ` — ${nivel.toFixed(1)} cm` : ''}`}
            </Text>
          </View>

          <View style={s.grade}>
            <Metrica rotulo={semSinal ? 'Último nível' : 'Nível atual'} valor={nivel?.toFixed(1)} unidade="cm" cor={risco.cor} />
            <Metrica rotulo="Velocidade" valor={semSinal ? null : vel?.toFixed(1)} unidade="cm/min" cor={tend.cor} />
            <Metrica rotulo="Tendência" valor={!semSinal && vel != null ? tend.label : null} cor={tend.cor} />
            <Metrica rotulo="Pico (últimas 60)" valor={pico?.toFixed(1)} unidade="cm" />
            <Metrica rotulo="Bateria" valor={bateria != null ? Math.round(bateria) : null} unidade="%" cor={corBateria(bateria)} />
            <Metrica rotulo="Tensão da bateria" valor={tensaoBat?.toFixed(2)} unidade="V" />
          </View>

          <Text style={s.rotulo}>Histórico recente</Text>
          <View style={s.card}>
            {niveis.length < 2 ? (
              <Text style={s.vazio}>Aguardando leituras…</Text>
            ) : (
              <Sparkline valores={niveis} largura={width - 64} cor={risco.cor} />
            )}
          </View>
          {ultima && (
            <Text style={s.rotulo}>
              Última leitura: {formatarData(ultima.created_at)}
              {semSinal ? '' : ` (atualizado há ${formatarIdade(idade)})`}
            </Text>
          )}
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  tela: { padding: 16, gap: 12 },
  titulo: { fontSize: 22, fontWeight: '600' },
  banner: { borderRadius: 10, padding: 12 },
  bannerTxt: { fontSize: 15, fontWeight: '600' },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metrica: { backgroundColor: '#F1EFE8', borderRadius: 8, padding: 12, width: '48%' },
  rotulo: { fontSize: 12, color: '#888780' },
  valor: { fontSize: 20, fontWeight: '600', marginTop: 4 },
  unidade: { fontSize: 12, color: '#888780', fontWeight: '400' },
  card: { borderWidth: 0.5, borderColor: '#D3D1C7', borderRadius: 12, padding: 16, minHeight: 80 },
  vazio: { color: '#888780', fontSize: 13 },
  erro: { color: '#A32D2D', fontSize: 13 },
});