'use strict';
(() => {
  const storageKey = 'soleful-owner-demo-v1';
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const seed = {
    owner_profiles: [{ id: 'demo', username: 'demo', display_name: 'Veronica Marie Castro' }],
    services: [{ id: 'demo-signature', name: 'The Soleful Signature', description: 'Sample personalized massage session.', price_cents: 10000, duration_minutes: 60, active: true, bookable: true }],
    appointments: [{ id: 'demo-appointment', service_id: 'demo-signature', appointment_date: new Date().toISOString().slice(0, 10), appointment_time: '14:00:00', guest_name: 'Demo Guest', guest_email: 'guest@example.com', status: 'requested', notes: 'Sample appointment' }],
    gallery_items: [],
    business_hours: days.map((day_name, weekday) => ({ weekday, day_name, is_open: true, open_time: '12:00', close_time: '18:00', slot_interval_minutes: 90 })),
    site_settings: [{ id: 1, headline: 'Return to your center.', subtitle: 'Personalized massage and bodywork in a private spa setting.', cta_label: 'Request an appointment' }],
    media: {}
  };

  function read() {
    const raw = localStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : structuredClone(seed);
  }
  function save(state) { localStorage.setItem(storageKey, JSON.stringify(state)); }

  function from(table) {
    const filters = [];
    const ordering = [];
    let action = 'select', payload, single = false;
    const query = {
      select() { return query; },
      eq(field, value) { filters.push(row => String(row[field]) === String(value)); return query; },
      order(field, options) { ordering.push([field, options?.ascending === false ? -1 : 1]); return query; },
      single() { single = true; return query; },
      update(value) { action = 'update'; payload = value; return query; },
      insert(value) { action = 'insert'; payload = value; return query; },
      upsert(value) { action = 'upsert'; payload = value; return query; },
      delete() { action = 'delete'; return query; },
      then(resolve, reject) { return Promise.resolve().then(execute).catch(error => ({data:null,error})).then(resolve, reject); }
    };
    function execute() {
      const state = read();
      const rows = state[table];
      const matches = row => filters.every(filter => filter(row));
      if (action === 'select') {
        const data = rows.filter(matches).sort((left, right) => {
          for (const [field, direction] of ordering) {
            const result = String(left[field] ?? '').localeCompare(String(right[field] ?? ''), undefined, { numeric:true });
            if (result) return direction * result;
          }
          return 0;
        });
        return { data: single ? data[0] || null : data, error:null };
      }
      if (action === 'delete') state[table] = rows.filter(row => !matches(row));
      if (action === 'update') rows.filter(matches).forEach(row => Object.assign(row, payload));
      if (action === 'insert') rows.push({ id:crypto.randomUUID(), ...payload });
      if (action === 'upsert') {
        const existing = rows.find(row => row.id === payload.id);
        if (existing) Object.assign(existing, payload);
        else rows.push(payload);
      }
      save(state);
      return { data:null, error:null };
    }
    return query;
  }

  const storage = {
    from() {
      return {
        async upload(path, file) {
          try {
            if (!['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(file.type) || file.size > 2000000) {
              throw new Error('Choose a JPG, PNG, WebP, GIF or AVIF image up to 2 MB.');
            }
            const image = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(file);
            });
            const state = read();
            state.media[path] = image;
            save(state);
            return { error:null };
          } catch (error) { return { error }; }
        },
        async remove(paths) {
          try {
            const state = read();
            paths.forEach(path => delete state.media[path]);
            save(state);
            return { error:null };
          } catch (error) { return { error }; }
        },
        getPublicUrl(path) { return { data:{ publicUrl:read().media[path] } }; }
      };
    }
  };
  window.solefulDemoStore = { from, storage };
})();
