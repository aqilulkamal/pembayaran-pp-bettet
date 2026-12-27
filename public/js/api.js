async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Permintaan gagal (${res.status})`);
  }
  return data;
}

function toQuery(params = {}) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, v);
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  getDashboard: (tahunAjaran) => request(`/api/dashboard${toQuery({ tahun_ajaran: tahunAjaran })}`),
  getFilters: () => request('/api/filters'),
  getSettings: () => request('/api/pengaturan'),
  updateSettings: (data) => request('/api/pengaturan', { method: 'PUT', body: JSON.stringify(data) }),
  uploadLogo: (dataUrl) => request('/api/pengaturan/logo', {
    method: 'POST',
    body: JSON.stringify({ data_url: dataUrl })
  }),
  getBillTypes: () => request('/api/jenis-tagihan'),
  updateBillType: (id, data) => request(`/api/jenis-tagihan/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  listSantri: (filters) => request(`/api/santri${toQuery(filters)}`),
  getSantriDetail: (id) => request(`/api/santri/${id}`),
  createSantri: (data) => request('/api/santri', { method: 'POST', body: JSON.stringify(data) }),
  updateSantri: (id, data) => request(`/api/santri/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteSantri: (id) => request(`/api/santri/${id}`, { method: 'DELETE' }),

  listTagihan: (filters) => request(`/api/tagihan${toQuery(filters)}`),
  createTagihan: (data) => request('/api/tagihan', { method: 'POST', body: JSON.stringify(data) }),
  generateBulkTagihan: (data) => request('/api/tagihan/bulk', { method: 'POST', body: JSON.stringify(data) }),
  updateTagihan: (id, data) => request(`/api/tagihan/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteTagihan: (id) => request(`/api/tagihan/${id}`, { method: 'DELETE' }),

  listPembayaran: (filters) => request(`/api/pembayaran${toQuery(filters)}`),
  getPembayaranDetail: (id) => request(`/api/pembayaran/${id}`),
  createPembayaran: (data) => request('/api/pembayaran', { method: 'POST', body: JSON.stringify(data) }),
  voidPembayaran: (id, alasan) => request(`/api/pembayaran/${id}/batal`, {
    method: 'POST',
    body: JSON.stringify({ alasan })
  }),

  getLaporan: (filters) => request(`/api/laporan${toQuery(filters)}`),

  // QRIS Otomatis
  listQris: (filters) => request(`/api/qris/transactions${toQuery(filters)}`),
  createQris: (data) => request('/api/qris/create', { method: 'POST', body: JSON.stringify(data) }),
  getQrisStatus: (orderId) => request(`/api/qris/${encodeURIComponent(orderId)}/status`),
  simulateQrisPay: (orderId) => request(`/api/qris/${encodeURIComponent(orderId)}/simulate-pay`, { method: 'POST' }),
  cancelQris: (orderId) => request(`/api/qris/${encodeURIComponent(orderId)}/cancel`, { method: 'POST' }),
  validateStaticQris: (payload) => request('/api/qris/validate-static', {
    method: 'POST',
    body: JSON.stringify({ payload })
  }),
  lookupPortalSantri: (nis) => request(`/api/portal/santri${toQuery({ nis })}`)
};
