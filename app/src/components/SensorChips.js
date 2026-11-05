import React from 'react';
import { ScrollView, TouchableOpacity, Text, StyleSheet } from 'react-native';

export default function SensorChips({ sensores, selecionado, onSelecionar }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
      {sensores.map((x) => (
        <TouchableOpacity
          key={x.id}
          onPress={() => onSelecionar(x.id)}
          style={[s.chip, selecionado === x.id && s.chipAtivo]}
        >
          <Text style={[s.txt, selecionado === x.id && s.txtAtivo]}>{x.nome}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  row: { gap: 8, paddingVertical: 4 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#F1EFE8' },
  chipAtivo: { backgroundColor: '#1a1a1a' },
  txt: { fontSize: 14, color: '#444' },
  txtAtivo: { color: '#fff', fontWeight: '600' },
});
