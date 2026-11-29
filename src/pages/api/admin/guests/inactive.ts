import type { APIRoute } from 'astro';

export const DELETE: APIRoute = async ({ request, locals }) => {
  if (!locals.adminUser || !locals.supabase) return Response.json({ error: 'Admin access required.' }, { status: 401 });
  if (request.headers.get('origin') !== new URL(request.url).origin) return Response.json({ error: 'Request origin is not allowed.' }, { status: 403 });
  const { data: rows, error: listError } = await locals.supabase.from('guests').select('id').eq('active', false);
  if (listError) return Response.json({ error: 'Tamu nonaktif gagal dihapus. Coba lagi.' }, { status: 503 });
  const ids = (rows ?? []).map((row: { id: string }) => row.id);
  if (!ids.length) return Response.json({ deleted: 0 });
  const { error: rsvpError } = await locals.supabase.from('guest_rsvps').delete().in('guest_id', ids);
  if (rsvpError) return Response.json({ error: 'Tamu nonaktif gagal dihapus. Coba lagi.' }, { status: 503 });
  const { error } = await locals.supabase.from('guests').delete().eq('active', false).in('id', ids);
  if (error) return Response.json({ error: 'Tamu nonaktif gagal dihapus. Coba lagi.' }, { status: 503 });
  return Response.json({ deleted: ids.length });
};
