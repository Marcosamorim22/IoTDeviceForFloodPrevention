import React, { useState, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { supabase } from '../supabase';
import { getDeviceId } from '../util';
import SensorChips from '../components/SensorChips';

export default function Relatar({ sensores, selecionado, onSelecionar }) {
  const [texto, setTexto] = useState('');
  const [msg, setMsg] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const ultimoEnvio = useRef(0);

  async function enviar() {
    const t = texto.trim();
    if (!selecionado) return setMsg({ ok: false, txt: 'Escolha um sensor.' });
    if (!t) return setMsg({ ok: false, txt: 'Escreva o relato.' });
    if (Date.now() - ultimoEnvio.current < 30000) {
      return setMsg({ ok: false, txt: 'Aguarde alguns segundos para enviar outro relato.' });
    }
    setEnviando(true);
    const { error } = await supabase
      .from('relatos')
      .insert({ sensor_id: selecionado, device_id: await getDeviceId(), texto: t });
    setEnviando(false);
    if (error) return setMsg({ ok: false, txt: 'Não foi possível enviar. Tente de novo.' });
    ultimoEnvio.current = Date.now();
    setTexto('');
    setMsg({ ok: true, txt: 'Relato enviado. Obrigado!' });
  }

  return (
    <ScrollView contentContainerStyle={s.tela} keyboardShouldPersistTaps="handled">
      <Text style={s.titulo}>Relatar situação</Text>
      <Text style={s.rotulo}>Perto de qual sensor você está?</Text>
      <SensorChips sensores={sensores} selecionado={selecionado} onSelecionar={onSelecionar} />
      <TextInput
        style={s.input}
        multiline
        maxLength={500}
        placeholder="Ex.: a água já invadiu a calçada e os carros estão com dificuldade de passar"
        value={texto}
        onChangeText={setTexto}
      />
      <Text style={s.rotulo}>{texto.length}/500</Text>
      <TouchableOpacity style={[s.botao, enviando && { opacity: 0.5 }]} onPress={enviar} disabled={enviando}>
        <Text style={s.botaoTxt}>{enviando ? 'Enviando…' : 'Enviar relato'}</Text>
      </TouchableOpacity>
      {msg && <Text style={{ color: msg.ok ? '#3B6D11' : '#A32D2D', fontSize: 14 }}>{msg.txt}</Text>}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  tela: { padding: 16, gap: 12 },
  titulo: { fontSize: 22, fontWeight: '600' },
  rotulo: { fontSize: 12, color: '#888780' },
  input: {
    borderWidth: 0.5, borderColor: '#B4B2A9', borderRadius: 10, padding: 12,
    minHeight: 120, textAlignVertical: 'top', fontSize: 15,
  },
  botao: { backgroundColor: '#1a1a1a', borderRadius: 10, padding: 14, alignItems: 'center' },
  botaoTxt: { color: '#fff', fontWeight: '600', fontSize: 15 },
});
