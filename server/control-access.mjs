const notice = `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Direção · Resenha Awards</title>
<style>body{margin:0;background:#10121f;color:#f2e5d7;font:16px system-ui;display:grid;min-height:100vh;place-items:center}main{max-width:36rem;padding:32px}a{color:#efbf82;margin-right:16px}</style>
<main><h1>Acesso à direção</h1><p>A central exige uma sessão com papel Director.</p>
<a href="/api/auth/discord?returnTo=%2Flive%2Fcontrole%2F">Entrar com Discord</a><a href="/live/">Voltar ao auditório</a></main></html>`

export function controlDenied(req, res, status = 403) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(req.method === 'HEAD' ? undefined : notice)
}
