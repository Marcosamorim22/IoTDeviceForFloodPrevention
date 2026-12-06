# App Android — Monitor de Alagamento

## 1. Criar o projeto (uma vez)
```
npx create-expo-app@latest app --template blank
cd app
npx expo install @supabase/supabase-js react-native-url-polyfill @react-native-async-storage/async-storage expo-location expo-task-manager expo-notifications react-native-svg expo-dev-client
npm install @react-native-firebase/app @react-native-firebase/messaging
```

## 2. Copiar os arquivos
Copie para dentro de `app/`, substituindo os existentes: `app.json`, `index.js`, `App.js` e a pasta `src/`.
Coloque também o `google-services.json` (baixado do Firebase) em `app/google-services.json`.
Copie `.env.example` para `.env` e preencha (URL do Supabase e a chave **publishable**).

## 3. Rodar no celular (precisa de "development build"; não funciona no Expo Go)
Com o celular em modo desenvolvedor, depuração USB ligada e Android Studio/SDK instalado:
```
npx expo run:android
```
Sem Android Studio: `npm i -g eas-cli`, `eas build --profile development --platform android` (conta Expo gratuita).

## 4. Ao abrir o app
Aba **Ajustes** → "Ativar alertas por proximidade" → permitir localização **"o tempo todo"**.
