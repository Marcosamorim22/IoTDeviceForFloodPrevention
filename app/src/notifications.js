import * as Notifications from 'expo-notifications';
import {
  getMessaging,
  onMessage,
  onNotificationOpenedApp,
  getInitialNotification,
} from '@react-native-firebase/messaging';

// Cria o canal "alertas" (o mesmo que o backend usa no push) e pede permissão no Android 13+.
export async function prepararNotificacoes(onForeground, onAbrir) {
  await Notifications.setNotificationChannelAsync('alertas', {
    name: 'Alertas de alagamento',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 500, 250, 500],
    sound: 'default',
  });
  await Notifications.requestPermissionsAsync();

  const m = getMessaging();
  const u1 = onMessage(m, onForeground); // app aberto: mostramos um banner dentro do app
  const u2 = onNotificationOpenedApp(m, () => onAbrir()); // toque na notificação (app em 2º plano)
  const inicial = await getInitialNotification(m); // toque na notificação (app fechado)
  if (inicial) onAbrir();

  return () => {
    u1();
    u2();
  };
}