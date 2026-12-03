// ── 설정·내 프로그램
const DEFAULTS = { aiKey: '', aiModel: 'claude-sonnet-5-5', fs: 15, theme: 'auto', cur: null };
const Settings = {
  v: { ...DEFAULTS },
  load() {
    try { Object.assign(this.v, JSON.parse(localStorage.getItem('mal.settings') || '{}')); } catch (e) { /* 처음 */ }
    this.apply();
  },
  save() {
    try { localStorage.setItem('mal.settings', JSON.stringify(this.v)); } catch (e) { /* 저장 못 함 */ }
  },
  set(k, val) { this.v[k] = val; this.save(); this.apply(); },
  apply() {
    const root = document.documentElement;
    if (this.v.theme === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', this.v.theme);
    const fs = +this.v.fs || 15;
    root.style.setProperty('--fs', fs + 'px');
    root.style.setProperty('--lh', Math.round(fs * 1.6) + 'px');
  },
  engineCfg() { return { ai_key: this.v.aiKey || '', ai_model: this.v.aiModel || DEFAULTS.aiModel }; },
};

// 프로그램: {id, name, code, updated, example?}
const Programs = {
  list: [], cur: null,
  async load() {
    this.list = (await DB.all('programs')) || [];
    if (!this.list.length) {
      try {   // DB 가 안 되던 때 localStorage 에 둔 것
        const old = JSON.parse(localStorage.getItem('mal.programs') || '[]');
        if (old.length) this.list = old;
      } catch (e) { /* 없음 */ }
    }
    this.list.sort((a, b) => b.updated - a.updated);
  },
  byId(id) { return this.list.find(p => p.id === id); },
  async create(name, code, extra = {}) {
    const p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: this.uniqueName(name), code, updated: Date.now(), ...extra };
    this.list.unshift(p);
    await this.persist(p);
    return p;
  },
  uniqueName(name) {
    const names = new Set(this.list.map(p => p.name));
    if (!names.has(name)) return name;
    for (let i = 2; ; i++) if (!names.has(`${name} (${i})`)) return `${name} (${i})`;
  },
  async persist(p) {
    try { await DB.put('programs', p); } catch (e) { /* 아래 */ }
    if (!DB.db) try { localStorage.setItem('mal.programs', JSON.stringify(this.list)); } catch (e) { /* 꽉 참 */ }
  },
  async remove(id) {
    this.list = this.list.filter(p => p.id !== id);
    try { await DB.del('programs', id); } catch (e) { /* 무시 */ }
    if (!DB.db) try { localStorage.setItem('mal.programs', JSON.stringify(this.list)); } catch (e) { /* 무시 */ }
  },
};
