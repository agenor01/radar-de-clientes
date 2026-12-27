# Radar de Clientes

App para Windows que encontra negócios locais, avalia os sites deles no celular (nota de 0 a 10), organiza o funil da dupla, gera diagnóstico em PDF e abre o WhatsApp Web com a mensagem pronta.

## ⬇️ Como instalar

1. Clique aqui: **[⬇️ Baixar o instalador](https://github.com/agenor01/radar-de-clientes/releases/latest/download/Radar-de-Clientes-Instalador.exe)** (fica sempre no [Release mais novo](https://github.com/agenor01/radar-de-clientes/releases/latest)).
2. Abra o instalador e clique em **Avançar → Instalar → Concluir**. Não precisa ser administrador.
3. Se aparecer "O Windows protegeu o computador": **Mais informações → Executar assim mesmo** (o app não tem assinatura paga, por isso o aviso).
4. Pronto: o atalho **Radar de Clientes** aparece na Área de Trabalho e no menu Iniciar.

Depois disso não precisa baixar de novo: o app se atualiza sozinho ao abrir e mostra um pop-up com o botão **Reiniciar agora** (com o app aberto, ele procura a cada 30 minutos). Para remover: menu Iniciar → Radar de Clientes → Desinstalar (seus dados não são apagados).

## 👥 Usar com a mesma conta da dupla

Quem já usa o app vai em **Ajustes → Nuvem → Copiar código de convite** e manda para você. No seu app: **Ajustes → Nuvem → Tenho um código de convite**, cole, clique em **Conectar** e crie sua conta.

## 📁 Cofre: notas do Obsidian com outras pessoas

**Quem é dono do cofre (uma vez só)**

1. Conecte a nuvem em Ajustes e entre na sua conta.
2. Abra a aba **Cofre**, clique em **Copiar código**, cole no **SQL Editor** do seu projeto em supabase.com e clique em **Run**.
3. Volte ao Radar, clique em **Já colei, continuar** e depois em **Escolher pasta do cofre**.
4. Em **Pastas e pessoas**, escolha o que compartilhar e libere quem pedir acesso.

**Quem foi convidado:** entre com o código de convite, abra a aba **Cofre** e clique em **Pedir acesso**. O dono vê seu nome e seu e-mail para decidir.

- Só notas de texto (`.md`) das pastas marcadas vão para a nuvem. Anexos, painéis, `06 Regras` e notas que parecem ter senha nunca vão.
- O Radar do dono precisa estar aberto para o Obsidian receber as mudanças. Fechado, ele se acerta ao abrir.
- Duas pessoas salvaram a mesma nota: ficam as duas, uma com "(versão de Fulano, data)" no nome.
- Nota apagada vai para a pasta `.trash` do cofre. Arquivo trocado fica guardado 30 dias em `%APPDATA%\Radar de Clientes\cofre-copias`.

**Se der problema:** "Falta preparar o cofre" quer dizer que o código não foi rodado no Supabase (pode rodar de novo). "Não achei o cofre em…" quer dizer que a pasta mudou de lugar: clique em **Trocar pasta**.

## Para quem mexe no código

A pasta `app/` é a interface. O app instalado lê `app/versao.json` deste repositório e baixa as telas novas (confere o hash de cada arquivo). Para publicar: altere `app/`, rode `node scripts/manifest.js <número maior> "o que mudou"` e envie para `main`. Cada versão nova vira um **Release** automático (`.github/workflows/release.yml`): o GitHub monta o instalador do Windows e anexa no Release `vN`, com as notas do `versao.json`.

Se mudar `main.js`, `preload.js` ou `cofre-disco.js`, quem já tem o app só recebe essa parte instalando de novo: aumente `casca` no `preload.js`, `CASCA` no `main.js` e `PROGRAMA` no `app/js/atualizar.js`. Os testes ficam em `testes/` (`testes\testar.ps1`).
