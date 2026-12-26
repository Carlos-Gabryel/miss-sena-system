# Miss Sena · Aulas particulares

Sistema para organizar aulas particulares: agenda, alunos, planos, atividades, relatórios e cobranças, com sincronização com o Google Agenda.

É um site estático, sem instalação nem etapa de build. Para rodar localmente:

```sh
python3 -m http.server 8000
```

## Google Agenda

1. No [Google Cloud](https://console.cloud.google.com/), crie um projeto e ative a **Google Calendar API**.
2. Em **Google Auth Platform**, configure o app como Externo e adicione seu e-mail como usuário de teste.
3. Crie um cliente do tipo **Aplicativo da Web** e, em **Origens JavaScript autorizadas**, coloque o endereço do site só com o domínio (por exemplo, `https://carlos-gabryel.github.io`).
4. Cole o Client ID em **Configurações** no sistema e clique em **Conectar**.

O acesso do Google dura cerca de uma hora e fica só na memória da página. Depois disso, clique em **Conectar agenda** de novo.

## Dados

Tudo fica salvo no navegador de quem usa (localStorage). Nada é enviado para este repositório. Use **Configurações > Baixar cópia** para guardar ou levar os dados a outro aparelho.
