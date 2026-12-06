import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { getMessaging, subscribeToTopic, unsubscribeFromTopic } from '@react-native-firebase/messaging';
import { distanciaM } from './util';

export const GEOFENCE_TASK = 'sensor-geofence';

// Roda em segundo plano quando o aparelho entra/sai do raio de um sensor.
// Entrar = assina o tópico de push do sensor; sair = cancela. A localização nunca sai do celular.
TaskManager.defineTask(GEOFENCE_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const { eventType, region } = data;
  const topico = `sensor_${region.identifier}`;
  try {
    if (eventType === Location.GeofencingEventType.Enter) {
      await subscribeToTopic(getMessaging(), topico);
    } else if (eventType === Location.GeofencingEventType.Exit) {
      await unsubscribeFromTopic(getMessaging(), topico);
    }
  } catch (e) {
    console.warn('Falha ao atualizar assinatura do tópico', topico, e);
  }
});

function regioes(sensores) {
  return sensores.map((s) => ({
    identifier: s.id,
    latitude: s.latitude,
    longitude: s.longitude,
    radius: s.raio_m ?? 500,
    notifyOnEnter: true,
    notifyOnExit: true,
  }));
}

// Caso o usuário já esteja dentro do raio quando o app abre, ajusta as assinaturas agora.
export async function sincronizarAssinaturas(sensores) {
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  for (const s of sensores) {
    const dentro =
      distanciaM(pos.coords.latitude, pos.coords.longitude, s.latitude, s.longitude) <= (s.raio_m ?? 500);
    const topico = `sensor_${s.id}`;
    if (dentro) await subscribeToTopic(getMessaging(), topico);
    else await unsubscribeFromTopic(getMessaging(), topico);
  }
}

export async function geofencingAtivo() {
  return Location.hasStartedGeofencingAsync(GEOFENCE_TASK);
}

export async function ativarGeofencing(sensores) {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') throw new Error('permissao_foreground');
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== 'granted') throw new Error('permissao_background');
  await Location.startGeofencingAsync(GEOFENCE_TASK, regioes(sensores));
  await sincronizarAssinaturas(sensores);
}

export async function desativarGeofencing(sensores) {
  if (await geofencingAtivo()) await Location.stopGeofencingAsync(GEOFENCE_TASK);
  for (const s of sensores) await unsubscribeFromTopic(getMessaging(), `sensor_${s.id}`);
}

// Chamado ao abrir o app: se já estava ativo, atualiza regiões (ex.: sensor novo) e assinaturas.
export async function reconciliarSeAtivo(sensores) {
  try {
    if (!(await geofencingAtivo())) return;
    await Location.startGeofencingAsync(GEOFENCE_TASK, regioes(sensores));
    await sincronizarAssinaturas(sensores);
  } catch (e) {
    console.warn('Falha ao reconciliar geofencing', e);
  }
}