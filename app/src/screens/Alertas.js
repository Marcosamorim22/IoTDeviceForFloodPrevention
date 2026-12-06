import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, FlatList, RefreshControl, StyleSheet } from 'react-native';
import { supabase } from '../supabase';
import { formatarData } from '../util';

export default function Alertas({ sensores, refreshKey }) {
  const [alertas, setAlertas] = useState([]);
  const [carregando, setCarregando] = useState(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    const { data } = await supabase
      .from('alertas')
      .select('*')
      .order('criado_em', { ascending: false })
      .limit(50);
    setAlertas(data ?? []);
    setCarregando(false);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar, refreshKey]);

  const nome = (id) => sensores.find((x) => x.id === id)?.nome ?? id;

  return (
    <View style={s.tela}>
      <Text style={s.titulo}>Alertas</Text>
      <FlatList
        data={alertas}
        keyExtractor={(a) => String(a.id)}
        refreshControl={<RefreshControl refreshing={carregando} onRefresh={carregar} />}
        ListEmptyComponent={<Text style={s.vazio}>Nenhum alerta até agora.</Text>}
        contentContainerStyle={{ gap: 10, paddingBottom: 16 }}
        renderItem={({ item }) => {
          const critico = item.nivel === 'critico';
          return (
            <View style={[s.card, { backgroundColor: critico ? '#FCEBEB' : '#FAEEDA' }]}>
              <Text style={[s.nivel, { color: critico ? '#A32D2D' : '#854F0B' }]}>
                {critico ? 'CRÍTICO' : 'ATENÇÃO'} · {nome(item.sensor_id)}
              </Text>
              <Text style={s.msg}>{item.mensagem}</Text>
              <Text style={s.data}>{formatarData(item.criado_em)}</Text>
            </View>
          );
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  tela: { flex: 1, padding: 16 },
  titulo: { fontSize: 22, fontWeight: '600', marginBottom: 12 },
  card: { borderRadius: 10, padding: 12, gap: 4 },
  nivel: { fontSize: 12, fontWeight: '700' },
  msg: { fontSize: 14, color: '#1a1a1a' },
  data: { fontSize: 11, color: '#888780' },
  vazio: { color: '#888780', fontSize: 13 },
});
