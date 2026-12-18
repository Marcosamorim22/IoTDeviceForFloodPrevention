import AsyncStorage from '@react-native-async-storage/async-storage';

// Mesmos limiares do dashboard (cm)
export const LIMIARES = { seguro: 10, atencao: 30, perigoso: 60 };

export function getRisco(cm) {
  if (cm == null) return { label: 'Sem dados', cor: '#888780', bg: '#F1EFE8' };
  if (cm <= LIMIARES.seguro) return { label: 'Seguro', cor: '#3B6D11', bg: '#EAF3DE' };
  if (cm <= LIMIARES.atencao) return { label: 'Atenção', cor: '#854F0B', bg: '#FAEEDA' };
  if (cm <= LIMIARES.perigoso) return { label: 'Perigoso', cor: '#A32D2D', bg: '#FCEBEB' };
  return { label: 'Crítico', cor: '#791F1F', bg: '#F7C1C1' };
}

// Acima disso a última leitura é considerada velha. O firmware publica a cada
// poucos segundos (deep sleep máximo de 15 s); se esse intervalo aumentar,
// aumente este limite também.
export const LIMITE_SEM_SINAL_S = 120;

export function idadeSegundos(iso, agora = Date.now()) {
  // Math.max: evita idade negativa se o relógio do celular estiver atrasado
  return Math.max(0, Math.floor((agora - new Date(iso).getTime()) / 1000));
}

export function formatarIdade(s) {
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  const dias = Math.floor(s / 86400);
  return dias === 1 ? '1 dia' : `${dias} dias`;
}

export function getTendencia(vel) {
  if (vel == null) return { label: '—', cor: '#888780' };
  if (vel > 1) return { label: 'Subindo ↑', cor: '#A32D2D' };
  if (vel < -1) return { label: 'Descendo ↓', cor: '#3B6D11' };
  return { label: 'Estável →', cor: '#888780' };
}

// Distância em metros entre dois pontos (fórmula de Haversine)
export function distanciaM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Identificador anônimo do aparelho (não tem nada pessoal)
export async function getDeviceId() {
  let id = await AsyncStorage.getItem('device_id');
  if (!id) {
    id = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
    await AsyncStorage.setItem('device_id', id);
  }
  return id;
}

export function formatarData(iso) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}