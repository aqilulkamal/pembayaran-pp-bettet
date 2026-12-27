import { api } from '../api.js';
import { billBadgeHtml, escapeHtml, showToast } from '../utils.js';

export async function renderPengaturan(container, app) {
  const [settings, billTypes] = await Promise.all([api.getSettings(), api.getBillTypes()]);

  container.innerHTML = `
    <div class="two-col">
      <div class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:12px">
            <img src="${escapeHtml(settings.logo_url || '/img/logo-bettet.png')}" alt="Logo Pondok Pesantren Bettet" class="settings-logo-preview" id="settings-logo-img" />
            <div>
              <h2 class="card-title">Identitas Pondok Pesantren &amp; Kwitansi</h2>
              <p class="card-subtitle">Data &amp; logo ini tampil di header aplikasi dan cetakan kwitansi resmi</p>
            </div>
          </div>
          <div>
            <input type="file" id="logo-file-input" accept="image/png,image/jpeg,image/webp" style="display:none" />
            <button type="button" class="btn btn-outline btn-sm" id="btn-upload-logo">📤 Upload Logo Pondok</button>
          </div>
        </div>
        <form id="settings-form">
          <div class="form-grid">
            <div class="form-group full">
              <label class="form-label" for="set-nama">Nama Pondok Pesantren</label>
              <input class="input" id="set-nama" name="nama_pesantren" value="${escapeHtml(settings.nama_pesantren)}" required />
            </div>
            <div class="form-group full">
              <label class="form-label" for="set-sub">Subjudul</label>
              <input class="input" id="set-sub" name="subjudul_pesantren" value="${escapeHtml(settings.subjudul_pesantren)}" />
            </div>
            <div class="form-group full">
              <label class="form-label" for="set-alamat">Alamat</label>
              <input class="input" id="set-alamat" name="alamat_pesantren" value="${escapeHtml(settings.alamat_pesantren)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="set-telp">Telepon</label>
              <input class="input" id="set-telp" name="telepon_pesantren" value="${escapeHtml(settings.telepon_pesantren)}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="set-ta">Tahun Ajaran Aktif</label>
              <input class="input" id="set-ta" name="tahun_ajaran_aktif" value="${escapeHtml(settings.tahun_ajaran_aktif)}" required />
            </div>
            <div class="form-group full">
              <label class="form-label" for="set-bendahara">Nama Bendahara Default</label>
              <input class="input" id="set-bendahara" name="bendahara_default" value="${escapeHtml(settings.bendahara_default)}" />
            </div>
            <div class="form-group full">
              <label class="form-label" for="set-catatan">Catatan Kaki Kwitansi</label>
              <textarea class="textarea" id="set-catatan" name="catatan_kwitansi" rows="2">${escapeHtml(settings.catatan_kwitansi)}</textarea>
            </div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Simpan Identitas</button>
          </div>
        </form>
      </div>

      <div class="card" style="grid-column:1 / -1">
        <div class="card-header">
          <div>
            <h2 class="card-title">Pengaturan Pembayaran Otomatis QRIS</h2>
            <p class="card-subtitle">Pilih mode Simulasi, konversi QRIS Statis Pesantren menjadi Dinamis otomatis, atau integrasi Midtrans Core API</p>
          </div>
        </div>
        <form id="qris-settings-form">
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label" for="qs-mode">Mode Operasi QRIS</label>
              <select class="select" id="qs-mode" name="qris_mode">
                <option value="simulasi" ${settings.qris_mode === 'simulasi' ? 'selected' : ''}>Mode Simulasi / Uji Lokal</option>
                <option value="dinamis_lokal" ${settings.qris_mode === 'dinamis_lokal' ? 'selected' : ''}>QRIS Dinamis dari QRIS Statis Pesantren + Webhook</option>
                <option value="midtrans" ${settings.qris_mode === 'midtrans' ? 'selected' : ''}>Midtrans Core API (Otomatis Penuh)</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="qs-expiry">Masa Berlaku Kode QRIS (menit)</label>
              <input type="number" class="input" id="qs-expiry" name="qris_expiry_minutes" min="2" max="180" value="${escapeHtml(settings.qris_expiry_minutes || '15')}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="qs-merchant">Nama Merchant QRIS</label>
              <input class="input" id="qs-merchant" name="qris_merchant_name" value="${escapeHtml(settings.qris_merchant_name || 'PP BETTET')}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="qs-city">Kota Merchant</label>
              <input class="input" id="qs-city" name="qris_merchant_city" value="${escapeHtml(settings.qris_merchant_city || 'PAMEKASAN')}" />
            </div>
            <div class="form-group">
              <label class="form-label" for="qs-unique">Kode Unik 3 Digit</label>
              <select class="select" id="qs-unique" name="qris_use_unique_code">
                <option value="false" ${settings.qris_use_unique_code !== 'true' ? 'selected' : ''}>Tidak Aktif (Nominal Pas)</option>
                <option value="true" ${settings.qris_use_unique_code === 'true' ? 'selected' : ''}>Aktif (+Rp 1–999 untuk deteksi mutasi otomatis)</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="qs-secret">Webhook Secret Token</label>
              <input class="input" id="qs-secret" name="qris_webhook_secret" value="${escapeHtml(settings.qris_webhook_secret || '')}" />
            </div>
            <div class="form-group full">
              <label class="form-label" for="qs-static">String QRIS Statis Asli Pesantren (untuk mode Dinamis)</label>
              <textarea class="textarea" id="qs-static" name="qris_static_payload" rows="3"
                placeholder="Tempel hasil scan teks dari QRIS statis pesantren (diawali 000201... dan diakhiri 6304XXXX)">${escapeHtml(settings.qris_static_payload || '')}</textarea>
              <div style="display:flex;gap:8px;align-items:center;margin-top:4px">
                <button type="button" class="btn btn-outline btn-sm" id="btn-validate-qris">Validasi QRIS Statis</button>
                <span class="small text-muted" id="qris-validate-msg"></span>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label" for="qs-mt-env">Midtrans Environment</label>
              <select class="select" id="qs-mt-env" name="midtrans_env">
                <option value="sandbox" ${settings.midtrans_env !== 'production' ? 'selected' : ''}>Sandbox (Pengujian)</option>
                <option value="production" ${settings.midtrans_env === 'production' ? 'selected' : ''}>Production (Live)</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="qs-mt-key">Midtrans Server Key</label>
              <input type="password" class="input" id="qs-mt-key" name="midtrans_server_key" value="${escapeHtml(settings.midtrans_server_key || '')}" placeholder="SB-Mid-server-..." />
            </div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Simpan Pengaturan QRIS</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Master Tarif 5 Jenis Tagihan</h2>
            <p class="card-subtitle">Nominal default yang terisi otomatis saat membuat tagihan baru</p>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px">
          ${billTypes.map((jt) => `
            <form class="bill-type-form" data-id="${jt.id}" style="border:1px solid var(--border);border-radius:10px;padding:12px;background:var(--surface-alt)">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                ${billBadgeHtml(jt.kode, jt.nama, jt.warna)}
                <span class="small text-muted">Kode: <code>${escapeHtml(jt.kode)}</code></span>
              </div>
              <div class="form-grid">
                <div class="form-group">
                  <label class="form-label">Siklus</label>
                  <select class="select" name="siklus">
                    ${['Bulanan', 'Caturwulan', 'Semester', 'Tahunan', 'Fleksibel'].map((s) => `
                      <option value="${s}" ${jt.siklus === s ? 'selected' : ''}>${s}</option>
                    `).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label">Tarif Default (Rp)</label>
                  <input type="number" class="input" name="nominal_default" min="0" value="${jt.nominal_default}" required />
                </div>
                <div class="form-group full">
                  <label class="form-label">Keterangan</label>
                  <input class="input" name="keterangan" value="${escapeHtml(jt.keterangan)}" />
                </div>
              </div>
              <div style="display:flex;justify-content:flex-end;margin-top:8px">
                <button type="submit" class="btn btn-outline btn-sm">Simpan Tarif ${escapeHtml(jt.nama)}</button>
              </div>
            </form>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  const logoInput = container.querySelector('#logo-file-input');
  const logoBtn = container.querySelector('#btn-upload-logo');
  const logoPreview = container.querySelector('#settings-logo-img');
  logoBtn.addEventListener('click', () => logoInput.click());
  logoInput.addEventListener('change', async () => {
    const file = logoInput.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran file logo maksimal 2 MB.', 'error');
      logoInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await api.uploadLogo(String(reader.result));
        logoPreview.src = res.logo_url;
        app.refreshShellBrand(res.pengaturan);
        showToast('Logo pondok pesantren berhasil diperbarui!');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        logoInput.value = '';
      }
    };
    reader.readAsDataURL(file);
  });

  container.querySelector('#settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    try {
      const updated = await api.updateSettings(payload);
      app.refreshShellBrand(updated);
      showToast('Identitas pesantren berhasil disimpan.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  container.querySelector('#btn-validate-qris').addEventListener('click', async () => {
    const val = container.querySelector('#qs-static').value.trim();
    const msgEl = container.querySelector('#qris-validate-msg');
    if (!val) {
      msgEl.textContent = 'Tempel teks QRIS statis terlebih dahulu.';
      msgEl.className = 'small text-danger';
      return;
    }
    try {
      const check = await api.validateStaticQris(val);
      if (check.valid) {
        msgEl.textContent = `Valid! Merchant: ${check.merchant_name || '-'} (${check.merchant_city || '-'})`;
        msgEl.className = 'small text-success';
      } else {
        msgEl.textContent = `Tidak valid: ${check.error}`;
        msgEl.className = 'small text-danger';
      }
    } catch (err) {
      msgEl.textContent = err.message;
      msgEl.className = 'small text-danger';
    }
  });

  container.querySelector('#qris-settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    try {
      await api.updateSettings(payload);
      showToast('Pengaturan QRIS otomatis berhasil disimpan.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  container.querySelectorAll('.bill-type-form').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = Number(form.dataset.id);
      const fd = new FormData(form);
      try {
        await api.updateBillType(id, {
          siklus: fd.get('siklus'),
          nominal_default: Number(fd.get('nominal_default')),
          keterangan: fd.get('keterangan')
        });
        showToast('Tarif jenis tagihan diperbarui.');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });
}
