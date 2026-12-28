export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`/api${path}`, { method, headers: body && { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
  const data = res.status === 204 ? null : await res.json()
  if (!res.ok) throw new Error(data.error)
  return data
}
