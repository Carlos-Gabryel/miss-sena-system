# Miss Sena · Aulas particulares

Sistema para organizar aulas particulares: agenda, alunos, planos, atividades, relatórios e cobranças, com sincronização com o Google Agenda.

É um site estático, sem instalação nem etapa de build. Para rodar localmente:

```sh
python3 -m http.server 8000
```

## Login e dados

O login (conta Google) e os dados usam o Firebase. Cada pessoa só acessa os próprios dados, conforme `firestore.rules`. Sem a configuração em `js/firebase-config.js`, o sistema funciona sem login e guarda tudo no navegador.

1. No [console do Firebase](https://console.firebase.google.com/), crie um projeto.
2. Em **Authentication**, ative o provedor **Google**. Em **Settings > Authorized domains**, adicione o domínio do site.
3. Em **Firestore Database**, crie o banco e publique o conteúdo de `firestore.rules` na aba **Rules**.
4. Em **Project settings**, adicione um app da Web e copie o `firebaseConfig` para `js/firebase-config.js` (`export default { ... };`).
5. No mesmo projeto, ative a [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com).

O `firebaseConfig` é público por natureza: a proteção vem das regras do Firestore.

## Google Agenda

Depois de entrar, use **Conectar agenda**. O acesso dura cerca de uma hora e fica só na memória da página.

## Biblioteca do Firebase

`vendor/firebase.js` é gerado com esbuild a partir do pacote `firebase` (13.5.1), só com as funções importadas em `js/cloud.js`.
