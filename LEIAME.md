# Visualizador Thórus

Visualizador BIM para obra: planta ou prancha → ambiente em 3D, disciplinas, filtros, corte, medição, comentários, tarefas, checklists, documentos e uso sem internet. Código próprio da Thórus sobre bibliotecas abertas: three (MIT), three-mesh-bvh (MIT), web-ifc (MPL-2.0) e pdf.js (Apache-2.0).

## Publicar no Fly.io
São duas máquinas, em São Paulo, feitas da mesma imagem:
- **Site** (`fly.toml`): pequena e sempre ligada. Atende a obra, guarda os dados num disco próprio e compara o Drive de hora em hora.
- **Conversora** (`fly.conversor.toml`): forte, com 4 núcleos e 8 GB. Liga quando chega modelo novo e desliga sozinha depois de 5 minutos sem trabalho. Só é vista pelo site, por dentro da rede privada, e não guarda nada.

**Antes, uma vez só:**
1. Peça para entrar na organização da Thórus no Fly (fly.io → Team). Ela precisa de cartão cadastrado e do plano **Developer**: o gratuito não oferece a máquina da conversora.
2. Use macOS, Linux ou WSL com `git`, `bash`, `curl` e `openssl`. Docker não é preciso: a imagem é montada no próprio Fly.
3. Instale o programa do Fly: https://fly.io/docs/flyctl/install/
4. Entre na conta: `fly auth login`
5. Tenha à mão a chave do Google (veja "Ler os projetos direto do Google Drive"). Pode ficar para depois.
6. Fonte da marca (opcional): a Klarheit Grotesk é comercial e não está neste repositório. Copie `KlarheitGrotesk-Regular.otf`, `-Medium.otf` e `-Bold.otf` para `public/marca/` antes de publicar. Sem elas, o site usa a fonte do aparelho.

**Publicar e atualizar:** `bash publicar-no-fly.sh thorus-visualizador ORGANIZACAO`, com o nome curto que aparece em `fly orgs list`. Ele cria as duas máquinas, o disco, o endereço privado e a senha entre elas, pede o arquivo da chave do Google, publica tudo e mostra o link do primeiro acesso. Abra o link, crie a conta de administrador e convide as pessoas em **Projetos → Pessoas**. Para atualizar, rode o mesmo comando: contas, dados e chave ficam como estão.

Os nomes no Fly são únicos no mundo. Se `thorus-visualizador` já estiver em uso, escolha outro: `bash publicar-no-fly.sh thorus-obra`.

**Endereço próprio (opcional):** `fly certs add obra.seudominio.com.br -a thorus-visualizador` e, no painel do domínio, um registro CNAME de `obra` para `thorus-visualizador.fly.dev`. O certificado HTTPS sai sozinho.

**Custo aproximado por mês**, pela tabela pública do Fly: site ligado o mês todo, cerca de US$ 7,50; disco de 20 GB, US$ 3; conversora, cerca de US$ 0,18 por hora de uso. São Paulo pode custar mais que essa tabela; confira o valor final no painel do Fly.

**Senhas e chaves** ficam no cofre do Fly (`fly secrets`), nunca nos arquivos deste projeto. Para trocar a chave do Google: `fly secrets set DRIVE_CHAVE_JSON=- -a thorus-visualizador < chave-nova.json`.

**Projetos que já nascem ligados:** o arquivo `projetos.json` lista os projetos e a pasta de cada um no Drive. Eles são criados junto com a conta de administrador, com a chave do Google no lugar. Para acrescentar um: `{ "nome": "…", "cliente": "…", "pasta": "link da pasta do projeto" }`. O arquivo só cria: projeto arquivado não volta, e mudanças feitas na tela não são desfeitas.

## Perfis
- **Administrador:** tudo, inclusive pessoas e acessos.
- **Equipe Thórus:** todos os projetos, envio de arquivos e posição das pranchas.
- **Obra ou cliente:** só os projetos liberados; comenta, cria tarefas e preenche checklists. Arquivo que a equipe retira deixa de abrir para ela.

**Entrar:** a entrada vale 30 dias e se renova com o uso. Oito senhas erradas em 15 minutos travam aquela conta, só naquele endereço de internet, por até 15 minutos. Os colegas do mesmo canteiro continuam entrando.

**Senha perdida:** um administrador gera um link novo em **Projetos → Pessoas → Nova senha**. Se quem perdeu é o único administrador, rode no computador onde o Fly está instalado:

`fly ssh console -a thorus-visualizador -C "node /app/servidor/novo-convite.mjs e-mail-da-conta"`

Ele mostra um link que vale 7 dias, uma vez só. Quem abre o link escolhe a senha nova. Fora do Fly: `node servidor/novo-convite.mjs e-mail-da-conta`.

## Ler os projetos direto do Google Drive
O servidor entra no Drive da Thórus só para ler. Ele não grava, não move e não apaga nada lá.

**Ligar uma vez só, por quem administra o Google Workspace:**
1. Em console.cloud.google.com, crie um projeto (por exemplo `visualizador-obra`) e ative a **Google Drive API**.
2. Em **IAM e administrador → Contas de serviço**, crie a conta `leitor-drive`. Não dê nenhum papel a ela.
3. Na conta criada, abra **Chaves → Adicionar chave → JSON**. O arquivo baixado é a chave: não envie por e-mail nem por mensagem.
4. No Google Drive, em cada um dos drives `100_PROJETOS` a `107_PROJETOS 2026`, abra **Gerenciar membros** e adicione o e-mail da conta de serviço como **Leitor**.
5. Rode `bash publicar-no-fly.sh` e informe o arquivo da chave quando ele pedir. Depois, apague o arquivo do computador.

Dois bloqueios comuns: contas do Google Cloud criadas depois de maio de 2024 proíbem chaves de conta de serviço, e o administrador precisa liberar a regra `iam.disableServiceAccountKeyCreation` só para este projeto; e o Workspace pode proibir membros de fora da organização em drives compartilhados, o que também impede adicionar a conta de serviço.

**Escolher o projeto:** em **Projetos → Novo projeto** aparece a lista de todos os projetos dos drives `100_PROJETOS` a `107_PROJETOS 2026`, com busca por obra, cliente ou código. Um toque cria o projeto, liga a pasta e traz modelos e pranchas. O drive de 2027 entra sozinho se seguir o mesmo nome e a conta de serviço for Leitora dele. Drives com outros nomes não aparecem.

**Quando ele confere a pasta:** a cada hora (`DRIVE_HORAS` no `fly.toml`), quando alguém abre um projeto que não é conferido há mais de meia hora e quando a equipe toca em **Atualizar agora**.

**O que ele carrega:**
- Arquitetura e estrutura: só da pasta `04 ARQUIVOS EXTERNOS`, sempre do último pacote recebido.
- Modelos da Thórus: da pasta `05 MODELOS`. Em **Menu → Arquivos do projeto → Pasta das instalações**, a equipe pode usar a pasta de entregas num projeto já entregue.
- De cada disciplina e número, a etapa mais avançada, depois a maior revisão, depois a data. A etapa nova que recomeça em R00 ganha da revisão alta da etapa anterior.
- **Sempre o mais novo:** o arquivo do Drive só substitui o salvo quando é mais novo. Se a pasta voltar para um mais velho, fica o salvo, e a equipe recebe o aviso.
- **Só IFC.** O visualizador não abre Revit, mas compara as datas: avisa quando há Revit sem IFC na `05 MODELOS`, quando o Revit é mais de 7 dias mais novo que o IFC e quando há IFC mais novo em outra pasta.
- IFC cortado no meio ou sem nenhuma peça não entra no lugar do bom.
- Climatização e outras disciplinas projetadas por terceiros: do último pacote recebido em arquivos externos, quando a Thórus não tem modelo próprio.
- Se o nome não disser a disciplina, vale a pasta (`Estrutural`, `Climatização`…), com aviso.
- Nunca: pastas de obsoletos, de compatibilização, de testes e de apartamentos personalizados, nem arquivos com ESTUDO, TESTE, CÓPIA ou SEM no nome. A lista "IFCs deixados de fora" mostra o motivo de cada um e permite incluir à mão. O incluído é lembrado pelo nome e pela pasta: a próxima revisão dele entra sozinha.
- Atalhos do Drive não são seguidos, porque podem levar a outro projeto. A equipe recebe o aviso e coloca na pasta o arquivo de verdade.
- Pranchas: das entregas, assim que houver executivo entregue; antes disso, de `02 TRABALHO`. A revisão nova entra sozinha na posição da anterior. Folha nova é trazida com um toque, ou todas de uma vez em **Trazer todas**. Nos projetos escolhidos da lista e nos do `projetos.json`, todas vêm sozinhas. Folha que sai da entrega sai do projeto, com aviso; a de uma disciplina ainda não entregue continua.

**Posição das pranchas:** o servidor encaixa cada folha na planta sem ninguém clicar. Ele lê o andar no título, a escala no carimbo e compara o desenho com o modelo da própria disciplina e com as pranchas já posicionadas. Só aceita quando uma medida se destaca muito ou quando duas concordam em 15 cm; a equipe vê "Posição automática, confira". As que ele não garante ficam como "Ainda sem posição", para posicionar com dois cliques, e cada uma posicionada ajuda as próximas. As pranchas de furação costumam ser as primeiras a encaixar, porque os furos do desenho batem com os do modelo. Pranchas giradas no papel precisam ser posicionadas à mão.

A versão nova só aparece para a obra depois de convertida; até lá fica a anterior.

**Quando a pasta tem problema:** se ela sumir, vier vazia, mudar de nome ou perder a maior parte dos arquivos de uma vez, nada é retirado, e a equipe recebe o aviso. A obra vê desde quando a pasta não é conferida. Se faltar disco, entra o que cabe, e o resto aparece na lista do que falta.

**Projeto ligado à pasta errada:** toque em **Desligar da pasta** e ligue a certa. O que veio da errada sai na hora, e a obra não abre mais. O que foi enviado à mão fica.

**Modelo fora de posição:** depois de cada mudança o servidor compara todos os modelos e avisa a equipe qual está deslocado, quanto e para onde. A obra não vê esse aviso.
- Altura: compara as cotas dos pavimentos de mesmo nome. Acusa a partir de 20 cm.
- Planta, com arquitetura: procura o encaixe das peças nas paredes. Acusa a partir de cerca de 10 cm, quando o modelo tem peças suficientes embutidas em parede, o que costuma valer para estrutura, elétrica e hidráulica.
- Planta, sem essa prova (SPDA, piscina, ventilação, ou projeto sem arquitetura): só acusa quando o modelo sai do prédio. A tela diz "deslocamento pequeno em planta não pôde ser medido".
- Rotação não é medida.

Sem o Google, `DRIVE_PASTA` pode apontar para uma pasta do próprio computador, como a do Google Drive para computador. Para testar: `node scripts/gerar-pasta-exemplo.mjs dados-teste/drive`.

## Memória, disco e cópia de segurança
**Prumadas e pilares de vários andares.** A peça desenhada inteira no modelo é dividida por pavimento na conversão. Assim o shaft aparece em todos os andares que atravessa, e a conferência de furos continua vendo a peça inteira.

**Conversão dos modelos.** O site manda para a conversora só os arquivos de cada trabalho e guarda o resultado. São até três modelos ao mesmo tempo, somando no máximo 6,5 GB de memória (`CONVERSORES` e `CONVERSOR_MB` nos dois arquivos do Fly). Se a conexão cair, o trabalho recomeça sozinho. O que falha três vezes (converter, comparar, posicionar ou cruzar) para de ser tentado, e a equipe é avisada, até alguém tocar em **Atualizar agora** ou chegar um arquivo novo. Verificação sem novidade no Drive não liga a conversora.

**Disco.** Começa com 20 GB e cresce de 10 em 10, até 100 GB, quando passa de 80% de uso. Ele cresce, mas não encolhe. Uma vez por dia, o site apaga o IFC original que veio do Drive e foi trocado há mais de sete dias, e guarda as versões leves das duas últimas revisões, para comparar. Nunca apaga o que foi enviado à mão, fotos, documentos ou modelos em uso.

**Cópia de segurança.** São duas, automáticas:
- O Fly guarda uma foto do disco inteiro por dia, durante 30 dias. Para ver: `fly volumes list -a thorus-visualizador` e `fly volumes snapshots list ID-DO-DISCO`.
- O site guarda em `/dados/copias` as três últimas cópias diárias (`COPIAS` no `fly.toml`) de contas, comentários, tarefas, posições das pranchas, fotos e envios à mão. Modelos do Drive ficam de fora, porque voltam de lá.

**Voltar para uma cópia de segurança.** São três passos, no computador onde o Fly está instalado:
1. Veja as cópias que existem, com a data de cada uma: `fly ssh console -a thorus-visualizador -C "node /app/servidor/restaurar.mjs"`
2. Rode o mesmo comando com o nome da escolhida no fim, por exemplo `fly ssh console -a thorus-visualizador -C "node /app/servidor/restaurar.mjs thorus-2026-12-20-06-00"`. Ele confere se a cópia está boa e deixa o pedido. Nada muda ainda.
3. Religue o site: `fly apps restart thorus-visualizador`. Ele volta com os dados daquela cópia.

O que estava no ar não se perde: fica no disco, em `/dados/antes-de-restaurar-<data>`. O que foi registrado depois da cópia não está nela. Os modelos do Drive voltam sozinhos, da pasta de cada projeto. Se o banco de dados estragar e não abrir, o site fica em manutenção, e os passos são os mesmos. Fora do Fly: `node servidor/restaurar.mjs`, sem e depois com o nome da cópia, e então pare e ligue o servidor.

**Avisos.** A tela de projetos avisa a equipe quando a cópia de segurança falha ou atrasa, quando o disco está acabando, quando uma pasta do Drive não é lida há mais de um dia e quando um trabalho desistiu depois de três tentativas. Para vigiar de fora, cadastre `https://thorus-visualizador.fly.dev/api/saude/tudo` num serviço que visita endereços de tempos em tempos. A resposta é 200 quando está tudo bem e 503 quando não está, com a parte que falhou: `banco`, `grava`, `copia`, `drive` ou `disco`. Nenhum dado dos projetos aparece ali. O próprio Fly usa `/api/saude`, que só olha se o banco responde.

## Desenvolver
- Numa máquina só, sem o Fly: `npm run build` e `npm run servidor`. Sem `CONVERSOR_URL`, a conversão roda ali mesmo.
- `npm run build` e `npm run teste-local`: servidor de teste em http://localhost:8090, com dados fictícios. As contas ficam em `dados-teste/acesso-teste.json`.
- `npm test`: roda tudo junto, em cerca de meio minuto: leitura de IFC, peças soltas, pavimentos, encaixe da prancha, geometria do 3D, fila de pedidos feitos sem sinal, servidor, escolha de arquivos, Drive, conferência de origem, cruzamento entre modelos (furos, passagens, revisões), divisão da memória, limpeza do disco, cópia de segurança, encaixe automático das pranchas, conversora, versão resumida do prédio, dias ruins do servidor e do Drive, volta de uma cópia de segurança, o combinado entre o servidor e o aplicativo e simulação completa do Fly (instalador e as duas máquinas).

## Carregar um projeto inteiro de uma pasta

`THORUS_EMAIL=… THORUS_SENHA=… node scripts/carregar-pasta.mjs <pasta> "<nome do projeto>" [endereço do servidor]` envia todos os IFCs e PDFs da pasta, reconhece a disciplina pelo código do arquivo e pula o que já foi enviado. Depois do envio, o servidor prepara sozinho a versão leve de cada modelo. Se houver arquivos com o mesmo nome em pastas diferentes, ele não envia nada e lista quais são. Rodar de novo mostra o que não entrou, com o motivo.

**Envio à mão, por aqui ou em Arquivos do projeto:** IFC cortado no meio e arquivo que não é IFC nem PDF são recusados na hora. Quando já existe um com o mesmo nome, o novo só toma o lugar depois de convertido; se não converter, o anterior continua valendo. Em projeto ligado ao Drive, o arquivo da pasta com o mesmo nome volta a valer na leitura seguinte: para trocar de vez, salve a revisão nova na pasta. Revisão com outro nome (R02 no lugar da R01) fica ao lado da anterior até ser salva na pasta também. Aí a anterior sai, e a posição da prancha passa para a nova.

## Funções na obra
- **Tela dividida:** planta e 3D juntos; toque na planta para entrar no local. A planta mostra uma prancha limpa por vez, sempre do pavimento aberto.
- **A prancha acompanha os filtros:** a última disciplina ligada manda na planta. "Estrutura + elétrica" abre a prancha da elétrica; ao trocar para "Estrutura + hidráulica", entra a da hidráulica no mesmo pavimento e no mesmo zoom. Com várias ligadas, as abas acima da planta escolhem qual ver. Escolher uma prancha à mão liga a disciplina dela no 3D. Sem prancha daquela disciplina no pavimento, a planta avisa e mostra o desenho tirado do modelo. A regra está em `src/acompanha.js`.
- **Prédio inteiro no tablet e no celular:** cada modelo tem duas versões de cada pavimento, a completa e uma resumida, com as mesmas peças e muito menos triângulos. Em projeto pesado, "Prédio" abre com a resumida; o pavimento aberto e o trecho de que a pessoa se aproxima entram completos sozinhos, e a medida sempre usa a versão completa. A resumida nasce junto com o modelo; nos que já estavam prontos, o servidor faz ao ligar, sem converter de novo (`servidor/resumir.mjs`). Vale para qualquer projeto, venha do Drive ou de envio manual. Se nem a resumida couber no aparelho, as peças com menos de 30 cm só aparecem de perto; o aviso de prédio grande demais fica para o que ainda passar disso.
- **Disciplinas:** as 8 sempre visíveis; a que não tem arquivo carregado aparece como "sem modelo".
- **Sistemas e cores:** ligar, deixar transparente, isolar e colorir por disciplina, sistema, arquivo ou propriedade. O resultado pode virar filtro salvo.
- **Faixa de vista:** régua ao lado do 3D com dois pegadores. Mostra só o que está entre as duas alturas, no 3D e na planta. Prontas: andar todo, piso, paredes e teto; ▲ e ▼ trocam de andar com a mesma faixa.
- **Cortar:** caixa com setas no 3D e bordas na planta, trecho riscado na planta ou corte por uma face.
- **Isolar:** toque em uma ou mais peças, no 3D ou na planta, e escolha só isto, ocultar, o sistema ou a disciplina.
- **Pedir ajuste:** toque no ponto, no 3D ou na planta. Guarda motivo, texto, peça, disciplina, endereço pelo pilar e uma imagem marcada que pode ser riscada. Cada comentário e cada tarefa tem um número no projeto, que não muda e não é usado de novo. Situações: aberto, em análise e resolvido. Com servidor, todos do projeto veem; na versão em link, ficam no banco do próprio link.
- **Medir:** pontos, laser, menor distância entre peças, comprimento e área na planta.
- **Modelos do projeto (toque no nome do projeto):** quantos modelos da pasta estão abertos, a revisão de cada um, o que tem revisão nova e o que falta carregar.
- **Endereço pelo pilar:** todo ponto, peça, furo e comentário diz onde fica pelos pilares da estrutura ("Entre P32 e P56, a 0,76 m do P32"). Precisa do modelo de estrutura.
- **Ficha do local (toque no nome do ambiente, no 3D):** pé-direito livre, furos e mudanças por perto e o que passa ali, por disciplina e altura.
- **Vista reta (Ferramentas):** parede, teto ou piso sem perspectiva, com altura desde o piso e distância desde a face do pilar. "Folha" gera uma A4 em escala, com carimbo e as revisões usadas.
- **Furos e passagens (Menu):** quadro de furos por pavimento, com medida, peça e distância ao pilar, para imprimir ou baixar em planilha; e os tubos que cruzam a estrutura sem furo no modelo. Eletroduto de até 50 mm conta como embutido.
- **O que mudou nas revisões (Menu):** compara a revisão aberta com a anterior e pinta o que é novo, alterado ou retirado, na planta e no 3D.
- **Andar pela planta:** arraste o ponto roxo para andar e o anel para girar.
- **Girar com o aparelho e ver pela câmera (Ferramentas, em telefone ou tablet):** pede permissão do aparelho e só funciona em endereço https.
- **QR code para a parede da obra (Menu):** escolha o ambiente na planta, confira o nome e imprima a folha para colar na parede. Quem aponta a câmera do celular para o código e tem acesso ao projeto abre direto naquele ambiente, em 3D.
- **Peças soltas:** peças muito longe do prédio são listadas em "Arquivos do projeto" (só para a equipe).

## No celular
A planta e o 3D ocupam a tela inteira, um de cada vez; o resto só aparece quando é usado. O código fica em `src/celular.js` e `src/celular.css` e vale até 600 px de largura em pé e até 520 px de altura deitado.
- **Trocar de tela:** botão "3D" na planta e quadrinho "Planta" no 3D. "Planta e 3D juntos" fica em Mais.
- **Planta:** toque para entrar no local; dois toques aproximam; segurar o dedo num ponto abre pedir ajuste, entrar, ver a peça e cortar em volta.
- **3D:** dois toques no piso entram ali; a alavanca no pé da tela anda; arrastar olha em volta.
- **Pavimento:** toque no botão do andar para a lista, ou arraste nele para cima e para baixo.
- **Voltar do aparelho:** fecha uma camada por vez, em vez de sair.
- **Em Mais:** modo sol, mão esquerda e tela sempre acesa, guardados em cada aparelho.

## Montar uma versão de avaliação
`TITULO="…" NOTA_1="…" NOTA_2="…" node scripts/montar-link.mjs <pasta-de-dados> "<projeto>|<outro projeto>" <pasta-saida>` gera uma cópia que abre sem servidor. O primeiro projeto abre sozinho; as notas aparecem no Menu. `REPO_1=…` e `REPO_2=…` apontam um `repositorio.json` com a lista de modelos da pasta, para o quadro de modelos. O link privado aceita até 256 MB por página: projeto grande vai sozinho, em um link só dele.
