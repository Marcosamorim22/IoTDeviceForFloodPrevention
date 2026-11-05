import React from 'react';
import Svg, { Polyline, Line } from 'react-native-svg';
import { LIMIARES } from '../util';

export default function Sparkline({ valores, largura, altura = 110, cor }) {
  if (valores.length < 2) return null;
  const max = Math.max(LIMIARES.perigoso, ...valores);
  const y = (v) => altura - (Math.min(v, max) / max) * altura;
  const pontos = valores
    .map((v, i) => `${(i / (valores.length - 1)) * largura},${y(v)}`)
    .join(' ');
  return (
    <Svg width={largura} height={altura}>
      <Line x1="0" x2={largura} y1={y(LIMIARES.atencao)} y2={y(LIMIARES.atencao)} stroke="#FAC775" strokeDasharray="4 3" />
      <Line x1="0" x2={largura} y1={y(LIMIARES.perigoso)} y2={y(LIMIARES.perigoso)} stroke="#F09595" strokeDasharray="4 3" />
      <Polyline points={pontos} fill="none" stroke={cor} strokeWidth="2.5" />
    </Svg>
  );
}
