// A tarefa de geofencing precisa ser definida ANTES de o app iniciar, por isso este import vem primeiro.
import './src/geofence';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import { registerRootComponent } from 'expo';
import App from './App';

// Notificações com "notification" são exibidas pelo sistema; este handler só evita avisos no log.
setBackgroundMessageHandler(getMessaging(), async () => {});

registerRootComponent(App);