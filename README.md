# Portinha · Sushi Bar & Omakasê (Leblon, RJ)

Site institucional responsivo desenvolvido para o **Portinha Sushi Bar & Omakasê**, comandado pelo **Chef Maciel Paiva (`@macielchef`)**.

## Informações incluídas
- **Experiências**: Omakasê (12 lugares no balcão com reserva antecipada) e Balcão livre (terça a sábado, 12h às 17h).
- **Endereço**: Rua Juquiá, 61 · Leblon, Rio de Janeiro - RJ.
- **Links oficiais**:
  - Reservas: https://portinhaomakase.manus.space
  - WhatsApp: +55 (21) 99965-6524
  - Instagram: https://www.instagram.com/macielchef/

## Estrutura
- `index.html` — Página principal com marcação semântica, Schema.org `Restaurant` e meta CSP.
- `css/estilo.css` — Visual editorial escuro (`sumi` + vermelhão + dourado), responsivo e acessível.
- `js/main.js` — Sistema interativo de pré-reserva (mapa dos 12 assentos), status ao vivo (fuso `America/Sao_Paulo`), lightbox, abas e gestão de cookies/LGPD.
- `img/` — Fotos em alta resolução reaproveitadas da base (`*.webp`) e fotos reais enviadas do Portinha (`img/portinha/`).
- `_headers`, `vercel.json`, `.htaccess` — Cabeçalhos HTTP de segurança prontos para Netlify/Cloudflare Pages, Vercel e Apache/Hostinger.
- `.well-known/security.txt` e `robots.txt`.

## Segurança e LGPD
- Banner granular de cookies (Essenciais obrigatórios, Preferências e Estatísticas em *opt-in* desativado por padrão).
- Modais de **Política de Privacidade (LGPD)**, **Preferências de Cookies** e **Termos de Reserva**, com opção de apagar todos os dados locais.
- Cookies gravados com `SameSite=Lax` (e `Secure` automaticamente sob HTTPS).
- Zero uso de `innerHTML` com dados do usuário (prevenção de XSS).
- Campo *honeypot* invisível e *cooldown* de envio no formulário de pré-reserva.
- Links externos com `rel="noopener noreferrer"`.

## Observação sobre fotos
As imagens enviadas em `img/portinha/` vieram em resolução de miniatura (~305×400 px). Para nitidez máxima em telas Retina/4K, substitua esses arquivos pelas versões originais em alta resolução mantendo os mesmos nomes.

## Como publicar
Envie o conteúdo desta pasta `site/` para sua hospedagem estática (Netlify, Cloudflare Pages, Vercel ou Hostinger).
