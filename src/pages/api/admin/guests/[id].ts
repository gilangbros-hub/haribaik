import type { APIRoute } from 'astro';

export const DELETE: APIRoute = async ({ request, locals, params }) => {
  if (!locals.adminUser || !locals.supabase) return Response.json({ error: 'Admin access required.' }, { status: 401 });
  if (request.headers.get('origin') !== new URL(request.url).origin) return Response.json({ error: 'Request origin is not allowed.' }, { status: 403 });
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.id ?? '')) return Response.json({ error: 'Tamu tidak ditemukan.' }, { status: 404 });
  const permanent = new URL(request.url).searchParams.get('permanent') === '1';
  if (!permanent) {
    const { data, error } = await locals.supabase.from('guests').update({ active: false, updated_at: new Date().toISOString() })
      .eq('id', params.id).eq('active', true).select('id').maybeSingle();
    if (error) return Response.json({ error: 'Tamu gagal dihapus. Coba lagi.' }, { status: 503 });
    if (!data) return Response.json({ error: 'Tamu tidak ditemukan atau sudah nonaktif.' }, { status: 404 });
    return Response.json({ removed: true });
  }
  const { data: guest, error: lookupError } = await locals.supabase.from('guests').select('active').eq('id', params.id).maybeSingle();
  if (lookupError) return Response.json({ error: 'Tamu gagal dihapus. Coba lagi.' }, { status: 503 });
  if (!guest) return Response.json({ error: 'Tamu tidak ditemukan.' }, { status: 404 });
  if (guest.active) return Response.json({ error: 'Nonaktifkan tamu terlebih dahulu sebelum menghapus permanen.' }, { status: 409 });
  const { error: rsvpError } = await locals.supabase.from('guest_rsvps').delete().eq('guest_id', params.id);
  if (rsvpError) return Response.json({ error: 'Tamu gagal dihapus. Coba lagi.' }, { status: 503 });
  const { data, error } = await locals.supabase.from('guests').delete().eq('id', params.id).eq('active', false).select('id').maybeSingle();
  if (error) return Response.json({ error: 'Tamu gagal dihapus. Coba lagi.' }, { status: 503 });
  if (!data) return Response.json({ error: 'Tamu tidak ditemukan.' }, { status: 404 });
  return Response.json({ deleted: true });
};

export const PATCH: APIRoute = async ({ request, locals, params }) => {
  if (!locals.adminUser || !locals.supabase) return Response.json({ error: 'Admin access required.' }, { status: 401 });
  if (request.headers.get('origin') !== new URL(request.url).origin) return Response.json({ error: 'Request origin is not allowed.' }, { status: 403 });
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.id ?? '')) return Response.json({ error: 'Tamu tidak ditemukan.' }, { status: 404 });
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: 'Data tidak valid.' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return Response.json({ error: 'Data tidak valid.' }, { status: 400 });
  if ('sent' in body && typeof body.sent === 'boolean') {
    const { data, error } = await locals.supabase.from('guests').update({ sent: body.sent, updated_at: new Date().toISOString() })
      .eq('id', params.id).eq('active', true).select('id').maybeSingle();
    if (error) return Response.json({ error: 'Status pengiriman gagal disimpan.' }, { status: 503 });
    if (!data) return Response.json({ error: 'Tamu tidak ditemukan atau sudah nonaktif.' }, { status: 404 });
    return Response.json({ saved: true });
  }
  if ('active' in body && body.active === true) {
    const { data, error } = await locals.supabase.from('guests').update({ active: true, updated_at: new Date().toISOString() })
      .eq('id', params.id).eq('active', false).select('id').maybeSingle();
    if (error) return Response.json({ error: 'Tamu gagal diaktifkan kembali.' }, { status: 503 });
    if (!data) return Response.json({ error: 'Tamu tidak ditemukan atau sudah aktif.' }, { status: 404 });
    return Response.json({ saved: true });
  }
  return Response.json({ error: 'Data tidak valid.' }, { status: 400 });
};
