# Orluva

![Tela de entrada da Orluva: o símbolo com ondas azuis por dentro, o nome e o campo do PIN](imagens/entrada.png)

App para Windows que encontra negócios locais, avalia os sites deles no celular (nota de 0 a 10), organiza o funil da dupla, gera diagnóstico em PDF e abre o WhatsApp Web com a mensagem pronta. Antes se chamava Radar de Clientes.

![Painel da Orluva com dados de exemplo: números do mês, atividade e retornos](imagens/painel.png)

## Como instalar

1. Baixe o instalador: **[Orluva-Instalador.exe](https://github.com/agenor01/radar-de-clientes/releases/latest/download/Orluva-Instalador.exe)** (fica sempre no [Release mais novo](https://github.com/agenor01/radar-de-clientes/releases/latest)).
2. Abra o instalador e clique em **Avançar → Instalar → Concluir**. Não precisa ser administrador.
3. Se aparecer "O Windows protegeu o computador": **Mais informações → Executar assim mesmo** (o app não tem assinatura paga, por isso o aviso).
4. Abra pelo atalho **Orluva** na Área de Trabalho ou no menu Iniciar e digite o PIN. Quem passa o PIN é a pessoa que te convidou.

Depois disso as telas se atualizam sozinhas: o app procura ao abrir e a cada 30 minutos, e avisa quando é hora de reiniciar. Para remover: menu Iniciar → Orluva → Desinstalar (seus dados não são apagados).

**Já tinha o Radar de Clientes?** As telas novas chegam sozinhas. Para trocar também o nome e o ícone no Windows, baixe o instalador e instale por cima. Clientes e ajustes continuam.

## Usar com a mesma conta da dupla

Quem já usa o app vai em **Ajustes → Nuvem → Copiar código de convite** e manda para você. No seu app: **Ajustes → Nuvem → Tenho um código de convite**, cole, clique em **Conectar** e crie sua conta.

## Foto, equipe e conjuntos

- **Foto de perfil:** clique no seu nome, no canto de baixo do menu, ou vá em **Ajustes → Você**. Com a nuvem ligada, a equipe também vê.
- **Quem está online:** o quadro **Equipe** mostra quem está com o app aberto, em que tela, e há quanto tempo os outros saíram.
- **Conjuntos:** no **Funil**, clique em **Selecionar** (ou Ctrl + clique num cartão), marque as empresas e clique em **Juntar em conjunto**. Na busca é só marcar as caixinhas. Renomeie na aba **Conjuntos**.

## Cofre: notas do Obsidian com outras pessoas

**Quem é dono do cofre (uma vez só)**

1. Conecte a nuvem em Ajustes e entre na sua conta.
2. Abra a aba **Cofre**, clique em **Copiar código**, cole no **SQL Editor** do seu projeto em supabase.com e clique em **Run**.
3. Volte à Orluva, clique em **Já colei, continuar** e depois em **Escolher pasta do cofre**.
4. Em **Pastas e pessoas**, escolha o que compartilhar e libere quem pedir acesso.

**Quem foi convidado:** entre com o código de convite, abra a aba **Cofre** e clique em **Pedir acesso**. O dono vê seu nome e seu e-mail para decidir.

- Só notas de texto (`.md`) das pastas marcadas vão para a nuvem. Anexos, painéis, `06 Regras` e notas que parecem ter senha nunca vão.
- A Orluva do dono precisa estar aberta para o Obsidian receber as mudanças. Fechada, ela se acerta ao abrir.
- Duas pessoas salvaram a mesma nota: ficam as duas, uma com "(versão de Fulano, data)" no nome.
- Nota apagada vai para a pasta `.trash` do cofre. Arquivo trocado fica guardado 30 dias em `%APPDATA%\Radar de Clientes\cofre-copias`.

**Se der problema:** "Falta preparar o cofre" quer dizer que o código não foi rodado no Supabase (pode rodar de novo). "Não achei o cofre em…" quer dizer que a pasta mudou de lugar: clique em **Trocar pasta**.

## Para quem mexe no código

A pasta `app/` é a interface. O app instalado lê `app/versao.json` deste repositório e baixa as telas novas (confere o hash de cada arquivo). Para publicar: altere `app/`, rode `node scripts/manifest.js <número maior> "o que mudou"` e envie para `main`. Cada versão nova vira um **Release** automático (`.github/workflows/release.yml`): o GitHub monta o instalador do Windows e anexa no Release `vN`, com as notas do `versao.json`.

Se mudar `main.js`, `preload.js` ou `cofre-disco.js`, quem já tem o app só recebe essa parte instalando de novo: aumente `casca` no `preload.js`, `CASCA` no `main.js` e `PROGRAMA` no `app/js/atualizar.js`. Os testes ficam em `testes/` (`testes\testar.ps1`).


Até a versão 10 o app se chamava Radar de Clientes. O endereço deste repositório, a pasta `%APPDATA%\Radar de Clientes` e as chaves do instalador continuam com o nome antigo de propósito: é por eles que o app de quem já usa encontra as atualizações e os dados.
