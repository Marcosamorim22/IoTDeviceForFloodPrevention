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
  { id: 'sensores', icone: '📊', rotulo: 'Sensores' },
  { id: 'alertas', icone: '🔔', rotulo: 'Alertas' },
  { id: 'relatar', icone: '✍️', rotulo: 'Relatar' },
  { id: 'ajustes', icone: '📍', rotulo: 'Ajustes' },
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

      <View style={s.corpo}>
        <View style={s.tabs}>
          {ABAS.map((a) => (
            <TouchableOpacity key={a.id} style={[s.tab, aba === a.id && s.tabSel]} onPress={() => setAba(a.id)}>
              <Text style={s.tabIcone}>{a.icone}</Text>
              <Text style={[s.tabTxt, aba === a.id && s.tabAtiva]}>{a.rotulo}</Text>
            </TouchableOpacity>
          ))}
        </View>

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
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: '#fff', paddingTop: StatusBar.currentHeight ?? 24 },
  banner: { backgroundColor: '#A32D2D', padding: 12 },
  bannerTitulo: { color: '#fff', fontWeight: '700' },
  bannerTxt: { color: '#fff', marginTop: 2 },
  corpo: { flex: 1, flexDirection: 'row' },
  tabs: { width: 76, borderRightWidth: 0.5, borderColor: '#D3D1C7', paddingTop: 8 },
  tab: { paddingVertical: 14, alignItems: 'center', borderLeftWidth: 3, borderLeftColor: 'transparent' },
  tabSel: { borderLeftColor: '#1a1a1a', backgroundColor: '#F4F3EF' },
  tabIcone: { fontSize: 22 },
  tabTxt: { fontSize: 11, marginTop: 2, color: '#888780' },
  tabAtiva: { color: '#1a1a1a', fontWeight: '700' },
});