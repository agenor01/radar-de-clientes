# Radar de Clientes

App para Windows (Electron) que busca negócios locais, avalia os sites com o PageSpeed, organiza o funil da dupla e gera diagnóstico em PDF.

A pasta `app/` é a interface. O app instalado lê `app/versao.json` deste repositório e baixa as telas novas sozinho (confere o hash de cada arquivo).

Para publicar uma atualização: mude o código em `app/`, rode `node scripts/manifest.js <número maior> "o que mudou"` e envie para a branch `main`.
