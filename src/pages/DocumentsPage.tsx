import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import { useAsync, useDebounced } from '../api/hooks';
import type { DocumentGroup, DocumentStatus, DocumentType, DriverDocument, PendingDocument } from '../api/types';
import { AsyncState, Badge, DateRange, Pager, ViewToggle } from '../components/ui';
import DocumentReviewDrawer from '../components/DocumentReviewDrawer';
import { confirmDialog, noticeDialog } from '../components/confirm';
import { ago, documentLabel, documentSlotLabel, documentStatusLabel, documentTypeLabel, driverStatusLabel, dt, fileSize, phone, vehicleClassLabel } from '../components/format';

const TAKE_GROUPS = 12;
const TAKE_LIST = 25;
type Filter = DocumentStatus | 'ALL';
type View = 'driver' | 'list';

/** Жолоочийн төрөл бүрийн шаардлагатай талууд — серверийн SLOTS-той ижил дараалал */
const SLOTS: Record<DocumentType, Array<string | null>> = {
  DRIVER_LICENSE: ['FRONT', 'BACK'],
  VEHICLE_CERTIFICATE: ['FRONT', 'BACK'],
  INSURANCE: [null],
  VEHICLE_PHOTO: ['FRONT', 'BACK', 'LEFT', 'RIGHT', 'INTERIOR_FRONT', 'INTERIOR_BACK'],
};
const TYPES = Object.keys(SLOTS) as DocumentType[];

export default function DocumentsPage() {
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<View>((params.get('view') as View) || 'driver');
  const [filter, setFilter] = useState<Filter>((params.get('status') as Filter) || 'PENDING');
  const [query, setQuery] = useState(params.get('q') ?? '');
  const q = useDebounced(query.trim());
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [skip, setSkip] = useState(0);
  const [open, setOpen] = useState<{ doc: PendingDocument; queue: PendingDocument[] } | null>(null);

  useEffect(() => { setSkip(0); }, [filter, q, from, to, view]);
  useEffect(() => {
    const next = new URLSearchParams(params);
    next.set('view', view); next.set('status', filter);
    if (q) next.set('q', q); else next.delete('q');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, filter, q]);

  const common = { status: filter === 'ALL' ? undefined : filter, q: q || undefined, from: from || undefined, to: to || undefined };
  const groups = useAsync(
    () => view === 'driver'
      ? api.get<{ items: DocumentGroup[]; total: number }>('/admin/documents/by-driver', { ...common, take: TAKE_GROUPS, skip })
      : Promise.resolve(null),
    [view, filter, q, from, to, skip],
  );
  const list = useAsync(
    () => view === 'list'
      ? api.get<{ items: PendingDocument[]; total: number }>('/admin/documents', { ...common, take: TAKE_LIST, skip })
      : Promise.resolve(null),
    [view, filter, q, from, to, skip],
  );
  const reload = () => { void groups.reload(); void list.reload(); };

  const total = view === 'driver' ? groups.data?.total : list.data?.total;
  const empty = view === 'driver' ? groups.data?.items.length === 0 : list.data?.items.length === 0;

  return (
    <>
      <h1 className="page-title">Баримт бичгийн хяналт</h1>
      <p className="page-sub">
        Жолоочийн байршуулсан баримтыг батлах, татгалзах — сүүлд ирсэн нь эхэндээ
        {total != null ? ` · ${view === 'driver' ? `${total} жолооч` : `${total} баримт`}` : ''}
      </p>

      <div className="toolbar">
        <ViewToggle value={view} options={[['driver', 'Жолоочоор'], ['list', 'Жагсаалтаар']]} onChange={setView} />
        <div className="tabs">
          {([['PENDING', 'Хүлээгдэж буй'], ['APPROVED', 'Батлагдсан'], ['REJECTED', 'Татгалзсан'], ['ALL', 'Бүгд']] as const).map(([v, label]) => (
            <button key={v} className={filter === v ? 'active' : ''} onClick={() => setFilter(v)}>{label}</button>
          ))}
        </div>
        <input placeholder="Жолоочийн нэр, утас, үнэмлэх..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ minWidth: 220 }} />
        <DateRange from={from} to={to} onChange={(r) => { setFrom(r.from); setTo(r.to); }} allowEmpty compact />
        <div className="spacer" />
        <button onClick={reload}>Шинэчлэх</button>
      </div>

      <AsyncState
        loading={view === 'driver' ? groups.loading : list.loading}
        error={view === 'driver' ? groups.error : list.error}
        empty={empty}
        emptyText={filter === 'PENDING' ? 'Хянагдахыг хүлээж буй баримт байхгүй байна' : 'Баримт олдсонгүй'}
      >
        {view === 'driver' ? (
          <div className={groups.refreshing ? 'dim' : ''}>
            {groups.data?.items.map((g) => (
              <DriverGroup key={g.driver.id} g={g} filter={filter} onOpen={(doc, queue) => setOpen({ doc, queue })} onChanged={reload} />
            ))}
            {groups.data && <Pager skip={skip} take={TAKE_GROUPS} total={groups.data.total} onChange={setSkip} />}
          </div>
        ) : (
          <>
            <div className={`table-wrap ${list.refreshing ? 'dim' : ''}`}>
              <table>
                <thead>
                  <tr><th>Жолооч</th><th>Баримт</th><th>Төлөв</th><th>Хэмжээ</th><th>Ирсэн</th><th>Хянасан</th><th></th></tr>
                </thead>
                <tbody>
                  {list.data?.items.map((d) => (
                    <tr key={d.id} className="clickable" onClick={() => setOpen({ doc: d, queue: list.data!.items.filter((x) => x.driver.id === d.driver.id) })}>
                      <td>
                        <strong>{d.driver.user.name ?? 'Нэргүй жолооч'}</strong>
                        <div className="muted">{phone(d.driver.user.phone)} · {driverStatusLabel[d.driver.status] ?? d.driver.status}</div>
                      </td>
                      <td>
                        {documentLabel(d)}
                        {d.expiresAt && <div className={`meta ${new Date(d.expiresAt) < new Date() ? 'neg' : ''}`}>хүчинтэй {dt(d.expiresAt).slice(0, 10)}</div>}
                      </td>
                      <td>
                        <Badge status={d.status} label={documentStatusLabel[d.status]} />
                        {d.rejectReason && <div className="meta">{d.rejectReason}</div>}
                      </td>
                      <td className="nowrap muted">{fileSize(d.sizeBytes)}</td>
                      <td className="nowrap muted">{dt(d.createdAt)}<div className="meta">{ago(d.createdAt)}</div></td>
                      <td className="nowrap muted">{d.reviewedAt ? dt(d.reviewedAt) : '—'}</td>
                      <td><button className="sm" onClick={(e) => { e.stopPropagation(); setOpen({ doc: d, queue: list.data!.items }); }}>{d.status === 'PENDING' ? 'Хянах' : 'Үзэх'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {list.data && <Pager skip={skip} take={TAKE_LIST} total={list.data.total} onChange={setSkip} />}
          </>
        )}
      </AsyncState>

      {open && (
        <DocumentReviewDrawer
          doc={open.doc}
          queue={open.queue}
          onClose={() => { setOpen(null); reload(); }}
          onReviewed={() => { /* цонх хаагдахад жагсаалт шинэчлэгдэнэ */ }}
        />
      )}
    </>
  );
}

/** Нэг жолоочийн карт: толгой (нэр, төлөв, тоо), доор нь төрөл бүрийн талуудын хавтан */
function DriverGroup({ g, filter, onOpen, onChanged }: {
  g: DocumentGroup; filter: Filter;
  onOpen: (doc: PendingDocument, queue: PendingDocument[]) => void;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const d = g.driver;
  const v = d.vehicles[0];
  const toPending = (doc: DriverDocument): PendingDocument => ({ ...doc, driverId: d.id, driver: { id: d.id, status: d.status, licenseNumber: d.licenseNumber, user: d.user } });
  // Тал бүрийн сүүлийн хувилбар (дахин илгээсэн бол хуучин нь нуугдана)
  const latest = new Map<string, DriverDocument>();
  for (const doc of g.documents) { const k = `${doc.type}:${doc.slot ?? ''}`; if (!latest.has(k)) latest.set(k, doc); }
  const pendingDocs = [...latest.values()].filter((x) => x.status === 'PENDING').map(toPending);
  const queue = [...latest.values()].map(toPending);

  const approveAll = async () => {
    if (!await confirmDialog({ title: `${pendingDocs.length} баримтыг бүгдийг нь батлах уу?`, subject: `${d.user.name ?? 'Нэргүй'} · ${phone(d.user.phone)}`, body: 'Бүх шаардлагатай баримт бүрдвэл жолоочийн бүртгэл автоматаар баталгаажна.', confirmLabel: 'Бүгдийг батлах' })) return;
    setBusy(true); setError(null);
    try {
      const r = await api.post<{ reviewed: string[]; driverApproved: boolean }>('/admin/documents/review-many', { documentIds: pendingDocs.map((x) => x.id), status: 'APPROVED' });
      if (r.driverApproved) void noticeDialog('Жолоочийн бүртгэл баталгаажлаа', 'Бүх шаардлагатай баримт бүрдсэн.');
      onChanged();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Батлаж чадсангүй'); } finally { setBusy(false); }
  };

  return (
    <div className="doc-group">
      <div className="doc-group-head">
        <div className="who">
          <div><strong>{d.user.name ?? 'Нэргүй жолооч'}</strong> <Badge status={d.status} label={driverStatusLabel[d.status] ?? d.status} /></div>
          <div className="muted">
            {phone(d.user.phone)} · үнэмлэх {d.licenseNumber}
            {v && <> · {v.plateNumber} {v.make} {v.model} ({vehicleClassLabel[v.vehicleClass] ?? v.vehicleClass})</>}
          </div>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {g.pendingCount > 0 && <Badge status="PENDING" label={`хүлээгдэж буй ${g.pendingCount}`} />}
          {g.approvedCount > 0 && <Badge status="APPROVED" label={`батлагдсан ${g.approvedCount}`} />}
          {g.rejectedCount > 0 && <Badge status="REJECTED" label={`татгалзсан ${g.rejectedCount}`} />}
          {g.missingSlots.length > 0 && <Badge status="NONE" label={`дутуу ${g.missingSlots.length}`} />}
          {g.complete && <Badge status="APPROVED" label="Бүрэн" />}
        </div>
        <div className="spacer" />
        <span className="muted nowrap" title={g.latestAt ? dt(g.latestAt) : ''}>
          сүүлд илгээсэн {g.latestAt ? `${dt(g.latestAt)} (${ago(g.latestAt)})` : '—'}
        </span>
        <Link className="link" to={`/drivers?driver=${d.id}`}>Профайл →</Link>
        {pendingDocs.length > 1 && (
          <button className="primary sm" disabled={busy} onClick={() => void approveAll()}>Бүгдийг батлах ({pendingDocs.length})</button>
        )}
        {pendingDocs.length > 0 && (
          <button className="sm" onClick={() => onOpen(pendingDocs[0], queue)}>Дараалан хянах</button>
        )}
      </div>
      {error && <div className="state error" style={{ padding: 8, marginBottom: 8 }}>{error}</div>}

      {TYPES.map((type) => {
        const slots = SLOTS[type];
        const tiles = slots.map((slot) => ({ slot, doc: latest.get(`${type}:${slot ?? ''}`) ?? null }));
        // Шүүлтэд таарахгүй төрлийг (ж: бүгд батлагдсан бол "хүлээгдэж буй" шүүлтэд) мөн харуулна — бүрдэл харагдах ёстой
        return (
          <div key={type}>
            <div className="doc-type-head">{documentTypeLabel[type]}</div>
            <div className="doc-grid">
              {tiles.map(({ slot, doc }) => doc ? (
                <button
                  key={`${type}:${slot}`}
                  type="button"
                  className={`doc-tile ${doc.status} ${filter !== 'ALL' && filter !== doc.status ? 'dim' : ''}`}
                  onClick={() => onOpen(toPending(doc), queue)}
                  title={`${documentLabel(doc)} · ${documentStatusLabel[doc.status]} · ирсэн ${dt(doc.createdAt)}`}
                >
                  <span className="t">{slot ? documentSlotLabel[slot] ?? slot : 'Баримт'}</span>
                  <span className="s">{documentStatusLabel[doc.status]} · {dt(doc.createdAt).slice(5)}</span>
                  {doc.status === 'REJECTED' && doc.rejectReason && <span className="s ellipsis" style={{ maxWidth: 140 }}>{doc.rejectReason}</span>}
                  {doc.expiresAt && new Date(doc.expiresAt) < new Date() && <span className="s neg">хугацаа дууссан</span>}
                </button>
              ) : (
                <div key={`${type}:${slot}`} className="doc-tile MISSING" title="Жолооч илгээгээгүй">
                  <span className="t">{slot ? documentSlotLabel[slot] ?? slot : 'Баримт'}</span>
                  <span className="s">илгээгээгүй</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
