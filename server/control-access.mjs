const notice = local => `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Direção · Resenha Awards</title>
<style>body{margin:0;background:#10121f;color:#f2e5d7;font:16px system-ui;display:grid;min-height:100vh;place-items:center}main{max-width:36rem;padding:32px}a{color:#efbf82;margin-right:16px}button{background:#efbf82;color:#181522;border:0;border-radius:4px;padding:8px 13px;margin:0 0 18px;font:inherit;cursor:pointer}</style>
<main><h1>Acesso à direção</h1><p>A central exige uma sessão com papel Director.</p>
${local ? '<form action="/api/live/local-director" method="post"><button type="submit">Entrar como diretor local</button></form>' : ''}
<a href="/api/auth/discord?returnTo=%2Flive%2Fcontrole%2F">Entrar com Discord</a><a href="/live/">Voltar ao auditório</a></main></html>`

export function controlDenied(req, res, status = 403, local = false) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(req.method === 'HEAD' ? undefined : notice(local))
}
