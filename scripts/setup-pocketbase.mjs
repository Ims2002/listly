// Crea (si no existen) las colecciones de Listly en tu PocketBase.
// Uso:  PB_URL=... PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... npm run setup:pb
// (o rellena esas variables en .env y ejecuta: node --env-file=.env scripts/setup-pocketbase.mjs)
//
// Compatible con PocketBase >= 0.23 (superusers + "fields") y con versiones anteriores
// (admins + "schema"). Es idempotente: si la colección ya existe, solo actualiza las reglas.
import PocketBase from 'pocketbase';

const url = process.env.PB_URL || process.env.VITE_PB_URL;
const email = process.env.PB_ADMIN_EMAIL;
const password = process.env.PB_ADMIN_PASSWORD;
const LISTS = process.env.PB_LISTS_COLLECTION || process.env.VITE_PB_LISTS_COLLECTION || 'listly_lists';
const ITEMS = process.env.PB_ITEMS_COLLECTION || process.env.VITE_PB_ITEMS_COLLECTION || 'listly_items';

if (!url || !email || !password) {
  console.error('Faltan PB_URL, PB_ADMIN_EMAIL o PB_ADMIN_PASSWORD.');
  process.exit(1);
}

const pb = new PocketBase(url);

// Reglas: sin login. El id de la lista es el "secreto" del enlace.
//  - listas: nadie puede listarlas todas (null = solo superuser), cualquiera con el id puede ver/editar.
//  - items: solo se pueden listar pasando ?list=<id> y filtrando por esa lista.
const LIST_RULES = { listRule: null, viewRule: '', createRule: '', updateRule: '', deleteRule: '' };
const ITEM_RULES = {
  listRule: 'list = @request.query.list',
  viewRule: '',
  createRule: '',
  updateRule: '',
  deleteRule: '',
};

async function login() {
  try {
    await pb.collection('_superusers').authWithPassword(email, password);
    return 'new';
  } catch (err) {
    if (err.status !== 404 && err.status !== 400) throw err;
    // PocketBase < 0.23
    const res = await pb.send('/api/admins/auth-with-password', {
      method: 'POST',
      body: { identity: email, password },
    });
    pb.authStore.save(res.token, res.admin);
    return 'legacy';
  }
}

async function find(name) {
  try {
    return await pb.collections.getOne(name);
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

function listsDef(mode) {
  if (mode === 'new') {
    return {
      name: LISTS,
      type: 'base',
      ...LIST_RULES,
      fields: [
        { name: 'title', type: 'text', required: true, max: 120 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    };
  }
  return {
    name: LISTS,
    type: 'base',
    ...LIST_RULES,
    schema: [{ name: 'title', type: 'text', required: true, options: { max: 120 } }],
  };
}

function itemsDef(mode, listsId) {
  if (mode === 'new') {
    return {
      name: ITEMS,
      type: 'base',
      ...ITEM_RULES,
      fields: [
        { name: 'list', type: 'relation', required: true, collectionId: listsId, maxSelect: 1, cascadeDelete: true },
        { name: 'text', type: 'text', required: true, max: 300 },
        { name: 'done', type: 'bool' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [`CREATE INDEX idx_${ITEMS}_list ON ${ITEMS} (list)`],
    };
  }
  return {
    name: ITEMS,
    type: 'base',
    ...ITEM_RULES,
    schema: [
      { name: 'list', type: 'relation', required: true, options: { collectionId: listsId, maxSelect: 1, cascadeDelete: true } },
      { name: 'text', type: 'text', required: true, options: { max: 300 } },
      { name: 'done', type: 'bool' },
    ],
    indexes: [`CREATE INDEX idx_${ITEMS}_list ON ${ITEMS} (list)`],
  };
}

async function ensure(name, def) {
  const existing = await find(name);
  if (existing) {
    const rules = name === LISTS ? LIST_RULES : ITEM_RULES;
    await pb.collections.update(existing.id, rules);
    console.log(`✓ ${name} ya existía — reglas actualizadas`);
    return existing;
  }
  const created = await pb.collections.create(def);
  console.log(`✓ ${name} creada`);
  return created;
}

try {
  const mode = await login();
  console.log(`Conectado a ${url} (${mode === 'new' ? 'PocketBase ≥ 0.23' : 'PocketBase < 0.23'})`);
  const lists = await ensure(LISTS, listsDef(mode));
  await ensure(ITEMS, itemsDef(mode, lists.id));
  console.log('Listo. Ya puedes arrancar la app.');
} catch (err) {
  console.error('Error:', err?.response?.message || err.message);
  if (err?.response?.data) console.error(JSON.stringify(err.response.data, null, 2));
  process.exit(1);
}
