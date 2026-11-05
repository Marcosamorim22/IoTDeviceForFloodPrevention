import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Linking } from 'react-native';
import { ativarGeofencing, desativarGeofencing, geofencingAtivo } from '../geofence';

export default function Ajustes({ sensores }) {
  const [ativo, setAtivo] = useState(false);
  const [msg, setMsg] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    geofencingAtivo().then(setAtivo).catch(() => {});
  }, []);

  async function alternar() {
    setOcupado(true);
    setMsg(null);
    try {
      if (ativo) {
        await desativarGeofencing(sensores);
        setAtivo(false);
      } else {
        await ativarGeofencing(sensores);
        setAtivo(true);
      }
    } catch (e) {
      if (e.message === 'permissao_background') {
        setMsg('Para receber alertas com o app fechado, permita a localização "o tempo todo" nas configurações do app.');
      } else if (e.message === 'permissao_foreground') {
        setMsg('Precisamos da permissão de localização para avisar quando você estiver perto de um sensor.');
      } else {
        setMsg('Não foi possível alterar. Verifique o GPS e a conexão.');
      }
    }
    setOcupado(false);
  }

  return (
    <ScrollView contentContainerStyle={s.tela}>
      <Text style={s.titulo}>Alertas por proximidade</Text>
      <Text style={s.texto}>
        Quando você estiver a até 500 m de um sensor, o app passa a receber os alertas de risco daquele local.
        Sua localização é usada só no seu aparelho e nunca é enviada para nenhum servidor.
      </Text>
      <View style={[s.status, { backgroundColor: ativo ? '#EAF3DE' : '#F1EFE8' }]}>
        <Text style={{ fontWeight: '600', color: ativo ? '#3B6D11' : '#444' }}>
          {ativo ? 'Ativado' : 'Desativado'}
        </Text>
      </View>
      <TouchableOpacity style={[s.botao, ocupado && { opacity: 0.5 }]} onPress={alternar} disabled={ocupado}>
        <Text style={s.botaoTxt}>{ativo ? 'Desativar' : 'Ativar alertas por proximidade'}</Text>
      </TouchableOpacity>
      {msg && (
        <>
          <Text style={s.erro}>{msg}</Text>
          <TouchableOpacity onPress={() => Linking.openSettings()}>
            <Text style={s.link}>Abrir configurações do app</Text>
          </TouchableOpacity>
        </>
      )}
      <Text style={s.sub}>Locais monitorados</Text>
      {sensores.map((x) => (
        <Text key={x.id} style={s.texto}>
          • {x.nome} (raio de {x.raio_m ?? 500} m)
        </Text>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  tela: { padding: 16, gap: 12 },
  titulo: { fontSize: 22, fontWeight: '600' },
  texto: { fontSize: 14, color: '#444', lineHeight: 20 },
  sub: { fontSize: 15, fontWeight: '600', marginTop: 8 },
  status: { borderRadius: 8, padding: 12 },
  botao: { backgroundColor: '#1a1a1a', borderRadius: 10, padding: 14, alignItems: 'center' },
  botaoTxt: { color: '#fff', fontWeight: '600', fontSize: 15 },
  erro: { color: '#A32D2D', fontSize: 14 },
  link: { color: '#185FA5', fontSize: 14, textDecorationLine: 'underline' },
});
