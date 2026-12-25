#!/usr/bin/env bash
# Cria e atualiza o Visualizador Thórus no Fly.io. Antes, uma vez: instale o flyctl e entre na conta com "fly auth login".
# Uso: bash publicar-no-fly.sh [nome-do-site] [organização]     Exemplo: bash publicar-no-fly.sh thorus-obra thorus
# A organização é o "slug" que aparece em "fly orgs list". Sem ela, o Fly usa ou pergunta a de quem entrou.
# Pode rodar de novo quando quiser: não apaga dados, contas nem a chave já guardada.
set -euo pipefail; cd "$(dirname "$0")"
diz() { printf '\n\033[1m%s\033[0m\n' "$*"; }; erro() { printf '\nParei: %s\n' "$*" >&2; exit 1; }
FLY="$(command -v fly || command -v flyctl || true)"; [ -n "$FLY" ] || erro "falta o programa do Fly (flyctl). Instale pela página https://fly.io/docs/flyctl/install/ e rode de novo."
"$FLY" auth whoami >/dev/null 2>&1 || erro "você ainda não entrou na conta do Fly. Rode: fly auth login"
site="${1:-$(sed -n 's/^app = "\(.*\)"/\1/p' fly.toml)}"; conv="$site-conversor"; org="${2:-}"; [[ -z "$org" || "$org" =~ ^[a-z0-9-]+$ ]] || erro "organização inválida. Veja o nome certo com: fly orgs list"; [[ "$site" =~ ^[a-z][a-z0-9-]{2,40}$ ]] || erro "use no nome só letras minúsculas, números e hífen."
# O nome escolhido fica nos dois arquivos, para as próximas atualizações.
troca() { sed "$1" "$2" > "$2.novo" && mv "$2.novo" "$2"; }
troca "s|^app = .*|app = \"$site\"|; s|^  CONVERSOR_URL = .*|  CONVERSOR_URL = \"http://$conv.flycast\"|" fly.toml; troca "s|^app = .*|app = \"$conv\"|" fly.conversor.toml

existe() { "$FLY" status -a "$1" >/dev/null 2>&1; }; tem() { "$FLY" secrets list -a "$1" 2>/dev/null | grep -qw "$2"; }
for a in "$site" "$conv"; do existe "$a" || { diz "Criando $a..."; "$FLY" apps create "$a" ${org:+--org "$org"} || erro "não consegui criar \"$a\". Se o nome já existe em outra conta, escolha outro: bash publicar-no-fly.sh outro-nome"; }; done

if ! tem "$site" CONVERSOR_SENHA || ! tem "$conv" CONVERSOR_SENHA; then
  diz "Criando a senha interna entre as duas máquinas..."; s="$(openssl rand -hex 32)"; for a in "$site" "$conv"; do printf '%s' "$s" | "$FLY" secrets set CONVERSOR_SENHA=- -a "$a" --stage >/dev/null; done; unset s
fi
if ! tem "$site" DRIVE_CHAVE_JSON; then
  diz "Chave do Google"; printf 'Arraste para cá o arquivo .json da chave e tecle Enter (ou só Enter para deixar para depois): '; read -r chave || chave=""; chave="${chave%\"}"; chave="${chave#\"}"; chave="${chave%\'}"; chave="${chave#\'}"; chave="${chave%% }"; chave="${chave//\\ / }"
  if [ -n "$chave" ]; then [ -f "$chave" ] || erro "não achei o arquivo $chave"; grep -q '"service_account"' "$chave" || erro "este arquivo não é uma chave de conta de serviço do Google."; "$FLY" secrets set DRIVE_CHAVE_JSON=- -a "$site" --stage < "$chave" >/dev/null; echo "Chave guardada no cofre do Fly."; else echo "Sem a chave, os projetos não são lidos do Drive. Rode este comando de novo quando tiver o arquivo."; fi
fi
# O disco nasce na primeira publicação do site, pelo [[mounts]] do fly.toml. O comando "volumes create" recusa São Paulo.
# Só os tipos de endereço: a lista normal do Fly termina com um texto de ajuda que também diz "public" e "private".
ips() { "$FLY" ips list -a "$conv" --json | { grep -oE '"Type": *"[a-z0-9_]+"' || true; }; }
[[ "$(ips)" == *private_v6* ]] || { diz "Criando o endereço privado da conversora..."; "$FLY" ips allocate-v6 --private -a "$conv" ${org:+--org "$org"}; }

diz "Publicando a conversora..."; "$FLY" deploy -c fly.conversor.toml -a "$conv" --ha=false --no-public-ips --remote-only -y
if ips | grep -qv private_v6; then erro "a conversora ficou com endereço público. Remova com \"fly ips release\" antes de continuar."; fi
diz "Publicando o site..."; "$FLY" deploy -c fly.toml -a "$site" --ha=false --remote-only -y

no_ar=""; for _ in $(seq 1 30); do curl -fsS --max-time 8 "https://$site.fly.dev/api/saude" >/dev/null 2>&1 && { no_ar=1; break; }; sleep 3; done
[ -n "$no_ar" ] || { "$FLY" logs -a "$site" --no-tail | tail -30; erro "o site não respondeu. As últimas mensagens estão acima."; }
diz "Pronto: https://$site.fly.dev"; convite="$("$FLY" logs -a "$site" --no-tail 2>/dev/null | grep -o '#convite=[A-Za-z0-9_-]*' | tail -1 || true)"
if [ -n "$convite" ]; then echo "Se ainda não há conta de administrador, crie por aqui (o link vale uma vez): https://$site.fly.dev/$convite"; fi
echo "Endereço próprio (opcional): fly certs add obra.seudominio.com.br -a $site, e um registro CNAME desse nome para $site.fly.dev"
