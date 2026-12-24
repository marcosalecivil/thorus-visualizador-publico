# Visualizador Thórus

Visualizador BIM da Thórus Engenharia para uso na obra: planta e 3D juntos, no celular, no tablet e no computador, com os modelos lidos direto do Google Drive.

## Para o TI: publicar no Fly.io

```bash
git clone https://github.com/marcosalecivil/thorus-visualizador-publico.git
cd thorus-visualizador-publico
fly auth login
fly orgs list
bash publicar-no-fly.sh thorus-visualizador ORGANIZACAO-DA-THORUS
```

Troque `ORGANIZACAO-DA-THORUS` pelo nome curto (slug) mostrado por `fly orgs list`. Sem ele, os aplicativos podem nascer na conta pessoal de quem entrou.

**Antes de rodar:**
- `flyctl` instalado (https://fly.io/docs/flyctl/install/), em macOS, Linux ou WSL. Docker não é preciso.
- Convite para a organização da Thórus no Fly (menu **Team**), com cartão cadastrado e plano **Developer**.
- Chave JSON de uma conta de serviço do Google, com a Drive API ativa e a conta como **Leitora** dos drives `100_PROJETOS` a `107_PROJETOS 2026`. Pode ficar para depois: basta rodar o script de novo.

**O que o script cria:** o site (`fly.toml`, 1 GB, sempre ligado, com disco de 20 GB), a conversora de modelos (`fly.conversor.toml`, 4 núcleos e 8 GB, só na rede privada, liga quando há trabalho) e a senha interna entre as duas, guardada no cofre do Fly. No fim, ele mostra o link do primeiro acesso, que cria a conta de administrador. Esse link é secreto: entregue só a quem vai administrar.

**Se o nome `thorus-visualizador` já estiver em uso no Fly:** `bash publicar-no-fly.sh outro-nome ORGANIZACAO-DA-THORUS`

**Para atualizar:** `git pull` e o mesmo script. Contas, dados e chave ficam como estão.

Nunca coloque chaves ou senhas neste repositório: ele é público.

- **Guia completo:** [LEIAME.md](LEIAME.md)
- **Testar:** `npm ci && npm run build && npm test`

© Thórus Engenharia. Código público para consulta e publicação interna; todos os direitos reservados. As bibliotecas de terceiros seguem as próprias licenças.
