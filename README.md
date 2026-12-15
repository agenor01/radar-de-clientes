# Radar de Clientes

App para Windows que encontra negócios locais, avalia os sites deles no celular (nota de 0 a 10), organiza o funil da dupla, gera diagnóstico em PDF e abre o WhatsApp Web com a mensagem pronta.

## ⬇️ Como instalar

1. Clique aqui: **[⬇️ Baixar o instalador](https://github.com/agenor01/radar-de-clientes/releases/latest/download/Radar-de-Clientes-Instalador.exe)** (fica sempre no [Release mais novo](https://github.com/agenor01/radar-de-clientes/releases/latest)).
2. Abra o instalador e clique em **Avançar → Instalar → Concluir**. Não precisa ser administrador.
3. Se aparecer "O Windows protegeu o computador": **Mais informações → Executar assim mesmo** (o app não tem assinatura paga, por isso o aviso).
4. Pronto: o atalho **Radar de Clientes** aparece na Área de Trabalho e no menu Iniciar.

Depois disso não precisa baixar de novo: o app se atualiza sozinho ao abrir e mostra o botão **Reiniciar agora**. Para remover: menu Iniciar → Radar de Clientes → Desinstalar (seus dados não são apagados).

## 👥 Usar com a mesma conta da dupla

Quem já usa o app vai em **Ajustes → Nuvem → Copiar código de convite** e manda para você. No seu app: **Ajustes → Nuvem → Tenho um código de convite**, cole, clique em **Conectar** e crie sua conta.

## Para quem mexe no código

A pasta `app/` é a interface. O app instalado lê `app/versao.json` deste repositório e baixa as telas novas (confere o hash de cada arquivo). Para publicar: altere `app/`, rode `node scripts/manifest.js <número maior> "o que mudou"` e envie para `main`. Cada versão nova vira um **Release** automático (`.github/workflows/release.yml`): o GitHub monta o instalador do Windows e anexa no Release `vN`, com as notas do `versao.json`.
