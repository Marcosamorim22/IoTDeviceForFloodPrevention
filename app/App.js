import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StatusBar } from 'react-native';
import { supabase } from './src/supabase';
import { prepararNotificacoes } from './src/notifications';
import { reconciliarSeAtivo } from './src/geofence';
import Sensores from './src/screens/Sensores';
import Alertas from './src/screens/Alertas';
import Relatar from './src/screens/Relatar';
import Ajustes from './src/screens/Ajustes';

const ABAS = [
  { id: 'sensores', rotulo: '📊 Sensores' },
  { id: 'alertas', rotulo: '🔔 Alertas' },
  { id: 'relatar', rotulo: '✍️ Relatar' },
  { id: 'ajustes', rotulo: '📍 Ajustes' },
];

export default function App() {
  const [aba, setAba] = useState('sensores');
  const [sensores, setSensores] = useState([]);
  const [selecionado, setSelecionado] = useState(null);
  const [banner, setBanner] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Lista de sensores (posição, raio)
  useEffect(() => {
    supabase
      .from('sensores')
      .select('*')
      .eq('ativo', true)
      .then(({ data }) => {
        if (data) {
          setSensores(data);
          setSelecionado((atual) => atual ?? data[0]?.id ?? null);
        }
      });
  }, []);

  // Canal de notificação + mensagens push
  useEffect(() => {
    let parar;
    prepararNotificacoes(
      (remote) => {
        setBanner(remote.notification ?? null);
        setRefreshKey((k) => k + 1);
      },
      () => setAba('alertas')
    ).then((fn) => (parar = fn));
    return () => parar && parar();
  }, []);

  // Se o geofencing já estava ativo, atualiza regiões e assinaturas ao abrir
  useEffect(() => {
    if (sensores.length) reconciliarSeAtivo(sensores);
  }, [sensores]);

  return (
    <View style={s.raiz}>
      {banner && (
        <TouchableOpacity style={s.banner} onPress={() => { setBanner(null); setAba('alertas'); }}>
          <Text style={s.bannerTitulo}>{banner.title}</Text>
          <Text style={s.bannerTxt}>{banner.body}</Text>
        </TouchableOpacity>
      )}

      <View style={{ flex: 1 }}>
        {aba === 'sensores' && (
          <Sensores sensores={sensores} selecionado={selecionado} onSelecionar={setSelecionado} />
        )}
        {aba === 'alertas' && <Alertas sensores={sensores} refreshKey={refreshKey} />}
        {aba === 'relatar' && (
          <Relatar sensores={sensores} selecionado={selecionado} onSelecionar={setSelecionado} />
        )}
        {aba === 'ajustes' && <Ajustes sensores={sensores} />}
      </View>

      <View style={s.tabs}>
        {ABAS.map((a) => (
          <TouchableOpacity key={a.id} style={s.tab} onPress={() => setAba(a.id)}>
            <Text style={[s.tabTxt, aba === a.id && s.tabAtiva]}>{a.rotulo}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: '#fff', paddingTop: StatusBar.currentHeight ?? 24 },
  banner: { backgroundColor: '#A32D2D', padding: 12 },
  bannerTitulo: { color: '#fff', fontWeight: '700' },
  bannerTxt: { color: '#fff', marginTop: 2 },
  tabs: { flexDirection: 'row', borderTopWidth: 0.5, borderColor: '#D3D1C7', paddingBottom: 12 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabTxt: { fontSize: 12, color: '#888780' },
  tabAtiva: { color: '#1a1a1a', fontWeight: '700' },
});
