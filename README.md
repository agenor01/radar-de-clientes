# Radar de Clientes

App para Windows que encontra negócios locais, avalia os sites deles no celular (nota de 0 a 10), organiza o funil da dupla, gera diagnóstico em PDF e abre o WhatsApp Web com a mensagem pronta.

## ⬇️ Como baixar e abrir

1. Clique aqui: **[Baixar o Radar de Clientes](https://github.com/agenor01/radar-de-clientes/releases/latest)** e baixe o arquivo `.zip`.
2. Clique com o botão direito no zip → **Extrair tudo**.
3. Abra a pasta **Radar de Clientes** e dê dois cliques em **Radar de Clientes.exe**.
4. Se aparecer "O Windows protegeu o computador": **Mais informações → Executar assim mesmo** (o app não tem assinatura paga, por isso o aviso).
5. Dica: botão direito no `.exe` → *Enviar para → Área de trabalho (criar atalho)*.

Depois disso não precisa baixar de novo: o app se atualiza sozinho ao abrir e mostra o botão **Reiniciar agora**.

## 👥 Usar com a mesma conta da dupla

Quem já usa o app vai em **Ajustes → Nuvem → Copiar código de convite** e manda para você. No seu app: **Ajustes → Nuvem → Tenho um código de convite**, cole, clique em **Conectar** e crie sua conta.

## Para quem mexe no código

A pasta `app/` é a interface. O app instalado lê `app/versao.json` deste repositório e baixa as telas novas (confere o hash de cada arquivo). Para publicar: altere `app/`, rode `node scripts/manifest.js <número maior> "o que mudou"` e envie para `main`. Para gerar o pacote: `npm i`, `npm run vendor`, `npx electron-builder --win dir --x64` e zipe a pasta `dist/win-unpacked`.
