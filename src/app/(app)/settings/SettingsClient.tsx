"use client";

import { useActionState, useState, useTransition } from "react";
import { motion } from "framer-motion";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Select,
  SPRING_EASE,
  Textarea,
} from "@/components/ui";
import type { Division } from "@/db/schema";
import {
  cn,
  formatLetterPreview,
  formatRoleLabel,
  getSekbidBadgeVariant,
} from "@/lib/utils";
import {
  createDivisionAction,
  generateInviteCodeAction,
  toggleDivisionStatusAction,
  updateDivisionAction,
  updateSchoolProfileAction,
  updateWorkflowSettingsAction,
  type ActionState,
  type InviteCodeResultState,
} from "./actions";

export interface SettingsClientProps {
  settings: {
    schoolName: string;
    npsn: string | null;
    schoolType: string;
    logoUrl: string | null;
    letterFormat: string;
    approvalStepsJson: string[];
  };
  periodLabel: string;
  divisions: Division[];
}

type TabKey = "profil" | "sekbid" | "persuratan" | "undangan";

const AVAILABLE_APPROVAL_STEPS = [
  "SEKBID_LEAD",
  "BPH",
  "MPK",
  "PEMBINA",
] as const;

const LETTER_TOKENS = [
  { token: "{no}", label: "No. urut" },
  { token: "{sekbid}", label: "Kode Sekbid" },
  { token: "{bulan_romawi}", label: "Bulan Romawi" },
  { token: "{tahun}", label: "Tahun" },
] as const;

const emptyActionState: ActionState = { ok: true };
const emptyInviteState: InviteCodeResultState = { ok: true };

function FeedbackBanner({ state }: { state: ActionState }) {
  if (state.error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-coral/30 bg-coral-soft px-3.5 py-2.5 text-xs font-medium text-coral-dark"
      >
        {state.error}
      </div>
    );
  }
  if (state.message) {
    return (
      <div
        role="status"
        className="rounded-xl border border-mint/30 bg-mint-soft px-3.5 py-2.5 text-xs font-medium text-mint-dark"
      >
        {state.message}
      </div>
    );
  }
  return null;
}

function DivisionRow({ division }: { division: Division }) {
  const [editing, setEditing] = useState(false);
  const [editState, submitEdit, isEditPending] = useActionState(
    updateDivisionAction,
    emptyActionState,
  );
  const [toggleMessage, setToggleMessage] = useState<ActionState | null>(null);
  const [isTogglePending, startToggle] = useTransition();

  function handleToggle() {
    const fd = new FormData();
    fd.set("id", division.id);
    fd.set("nextActive", String(!division.isActive));
    startToggle(async () => {
      const res = await toggleDivisionStatusAction(fd);
      setToggleMessage(res);
    });
  }

  return (
    <div
      className={cn(
        "rounded-2xl border p-4 transition-all duration-[200ms]",
        division.isActive
          ? "border-hair bg-paper shadow-[var(--shadow-sm)]"
          : "border-hair/70 bg-canvas opacity-75",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                division.isActive
                  ? getSekbidBadgeVariant(division.code)
                  : "default"
              }
            >
              {division.code}
            </Badge>
            <Badge variant={division.isActive ? "mint" : "default"}>
              {division.isActive ? "Aktif" : "Nonaktif"}
            </Badge>
            <span className="text-[11px] font-medium text-muted tabular-nums">
              Urutan #{division.sortOrder}
            </span>
          </div>
          <p className="mt-2 font-display text-sm font-bold text-ink sm:text-base">
            {division.name}
          </p>
          {division.description && (
            <p className="mt-0.5 text-xs leading-relaxed text-muted">
              {division.description}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? "Tutup" : "Edit"}
          </Button>
          <Button
            size="sm"
            variant={division.isActive ? "danger" : "mint"}
            loading={isTogglePending}
            onClick={handleToggle}
          >
            {division.isActive ? "Nonaktifkan" : "Aktifkan"}
          </Button>
        </div>
      </div>

      {toggleMessage && (
        <div className="mt-3">
          <FeedbackBanner state={toggleMessage} />
        </div>
      )}

      {editing && (
        <form
          action={submitEdit}
          className="mt-4 flex flex-col gap-3 border-t border-hair/70 pt-4"
        >
          <input type="hidden" name="id" value={division.id} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              name="code"
              label="Kode Sekbid"
              defaultValue={division.code}
              mono
              required
              error={editState.fieldErrors?.code}
            />
            <Input
              name="name"
              label="Nama Seksi Bidang"
              defaultValue={division.name}
              required
              className="sm:col-span-2"
              error={editState.fieldErrors?.name}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-3">
              <Textarea
                name="description"
                label="Deskripsi Singkat"
                rows={2}
                defaultValue={division.description ?? ""}
                error={editState.fieldErrors?.description}
              />
            </div>
            <Input
              name="sortOrder"
              type="number"
              label="Urutan"
              defaultValue={division.sortOrder}
              min={0}
              max={999}
              required
              error={editState.fieldErrors?.sortOrder}
            />
          </div>
          <FeedbackBanner state={editState} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditing(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={isEditPending}
            >
              Simpan Perubahan
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export function SettingsClient({
  settings,
  periodLabel,
  divisions,
}: SettingsClientProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("profil");

  const [profileState, submitProfile, isProfilePending] = useActionState(
    updateSchoolProfileAction,
    emptyActionState,
  );

  const [createDivState, submitCreateDiv, isCreateDivPending] = useActionState(
    createDivisionAction,
    emptyActionState,
  );

  const [letterFormat, setLetterFormat] = useState(settings.letterFormat);
  const [approvalSteps, setApprovalSteps] = useState<string[]>(
    settings.approvalStepsJson.length > 0
      ? settings.approvalStepsJson
      : ["BPH", "MPK", "PEMBINA"],
  );
  const [workflowState, submitWorkflow, isWorkflowPending] = useActionState(
    updateWorkflowSettingsAction,
    emptyActionState,
  );

  const [inviteState, submitInvite, isInvitePending] = useActionState(
    generateInviteCodeAction,
    emptyInviteState,
  );
  const [copiedField, setCopiedField] = useState<"code" | "link" | null>(null);

  const activeDivisions = divisions.filter((d) => d.isActive);
  const availableStepsToAdd = AVAILABLE_APPROVAL_STEPS.filter(
    (step) => !approvalSteps.includes(step),
  );

  function moveStep(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= approvalSteps.length) return;
    setApprovalSteps((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  }

  function removeStep(index: number) {
    if (approvalSteps.length <= 1) return;
    setApprovalSteps((prev) => prev.filter((_, i) => i !== index));
  }

  function addStep(step: string) {
    if (approvalSteps.includes(step)) return;
    setApprovalSteps((prev) => [...prev, step]);
  }

  async function copyText(text: string, field: "code" | "link") {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      setCopiedField(null);
    }
  }

  const tabs: ReadonlyArray<{ key: TabKey; label: string }> = [
    { key: "profil", label: "Profil Sekolah" },
    { key: "sekbid", label: `Sekbid (${activeDivisions.length})` },
    { key: "persuratan", label: "Surat & Approval" },
    { key: "undangan", label: "Kode Undangan" },
  ];

  const inviteSharePath = inviteState.code
    ? `/login?tab=invite&code=${encodeURIComponent(inviteState.code)}`
    : "";

  return (
    <div className="flex flex-col gap-5">
      {/* Pill Tab Navigasi Pengaturan */}
      <div
        role="tablist"
        aria-label="Kategori pengaturan sekolah"
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-hair bg-paper p-1.5 shadow-[var(--shadow-sm)] sm:grid-cols-4"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "relative min-h-[42px] cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-indigo sm:text-sm",
                isActive ? "text-indigo-dark" : "text-muted hover:text-ink",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="settings-tab-pill"
                  transition={{ duration: 0.22, ease: SPRING_EASE }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-indigo-soft"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Profil Sekolah */}
      {activeTab === "profil" && (
        <Card>
          <CardHeader>
            <CardTitle>Profil Identitas Sekolah</CardTitle>
            <CardDescription>
              Nama dan jenis sekolah yang disimpan di sini akan langsung tampil
              otomatis pada halaman masuk, sidebar, dan header laporan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={submitProfile} className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <Input
                    name="schoolName"
                    label="Nama Sekolah"
                    defaultValue={settings.schoolName}
                    required
                    error={profileState.fieldErrors?.schoolName}
                  />
                </div>
                <Select
                  name="schoolType"
                  label="Jenjang Sekolah"
                  defaultValue={settings.schoolType}
                  required
                  error={profileState.fieldErrors?.schoolType}
                >
                  <option value="SMA">SMA</option>
                  <option value="SMK">SMK</option>
                  <option value="MA">MA</option>
                </Select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  name="npsn"
                  label="NPSN (Opsional)"
                  defaultValue={settings.npsn ?? ""}
                  placeholder="8 digit angka"
                  mono
                  maxLength={8}
                  hint="Hanya disimpan sebagai informasi kop/dokumen resmi sekolah."
                  error={profileState.fieldErrors?.npsn}
                />
                <Input
                  name="logoUrl"
                  type="url"
                  label="URL Logo Sekolah (Opsional)"
                  defaultValue={settings.logoUrl ?? ""}
                  placeholder="https://.../logo-sekolah.png"
                  hint="Gunakan tautan gambar publik HTTPS jika tersedia."
                  error={profileState.fieldErrors?.logoUrl}
                />
              </div>

              <FeedbackBanner state={profileState} />

              <div className="flex justify-end border-t border-hair/70 pt-4">
                <Button type="submit" variant="primary" loading={isProfilePending}>
                  Simpan Profil Sekolah
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* TAB 2: Daftar Seksi Bidang Dinamis */}
      {activeTab === "sekbid" && (
        <div className="flex flex-col gap-5">
          <Card variant="accent">
            <CardHeader className="border-indigo/15">
              <CardTitle className="text-indigo-dark">
                Tambah Seksi Bidang Baru
              </CardTitle>
              <CardDescription className="text-ink-2">
                Tambahkan divisi baru pada periode{" "}
                <strong className="text-ink">{periodLabel}</strong> sesuai
                AD/ART sekolah. Data tidak di-hardcode 10 bidang.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={submitCreateDiv} className="flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-4">
                  <Input
                    name="code"
                    label="Kode Sekbid"
                    placeholder="SEKBID-11"
                    mono
                    required
                    error={createDivState.fieldErrors?.code}
                  />
                  <div className="sm:col-span-2">
                    <Input
                      name="name"
                      label="Nama Seksi Bidang"
                      placeholder="Contoh: Literasi Digital & Jurnalistik"
                      required
                      error={createDivState.fieldErrors?.name}
                    />
                  </div>
                  <Input
                    name="sortOrder"
                    type="number"
                    label="Urutan"
                    defaultValue={divisions.length + 1}
                    min={0}
                    max={999}
                    required
                    error={createDivState.fieldErrors?.sortOrder}
                  />
                </div>
                <Textarea
                  name="description"
                  label="Deskripsi Singkat (Opsional)"
                  rows={2}
                  placeholder="Jelaskan fokus program dan tanggung jawab divisi ini."
                  error={createDivState.fieldErrors?.description}
                />
                <FeedbackBanner state={createDivState} />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="ink"
                    loading={isCreateDivPending}
                  >
                    + Tambah Sekbid
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Daftar Seksi Bidang ({divisions.length})</CardTitle>
                  <CardDescription>
                    {activeDivisions.length} aktif ·{" "}
                    {divisions.length - activeDivisions.length} nonaktif. Sekbid
                    yang dinonaktifkan tetap tersimpan untuk arsip historis.
                  </CardDescription>
                </div>
                <Badge variant="indigo" mono>
                  Periode {periodLabel}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {divisions.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">
                  Belum ada Seksi Bidang pada periode aktif. Tambahkan di atas
                  atau jalankan seeder terlebih dahulu.
                </p>
              ) : (
                divisions.map((division) => (
                  <DivisionRow key={division.id} division={division} />
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: Format Penomoran Surat & Approval Steps */}
      {activeTab === "persuratan" && (
        <Card>
          <CardHeader>
            <CardTitle>Format Nomor Surat &amp; Alur Persetujuan</CardTitle>
            <CardDescription>
              Atur pola penomoran otomatis surat OSIS serta urutan pihak yang
              wajib menyetujui proposal dan LPJ.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={submitWorkflow} className="flex flex-col gap-6">
              <div className="flex flex-col gap-3">
                <Input
                  name="letterFormat"
                  label="Pola Format Nomor Surat"
                  value={letterFormat}
                  onChange={(e) => setLetterFormat(e.target.value)}
                  mono
                  required
                  error={workflowState.fieldErrors?.letterFormat}
                />

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted">Sisipkan token:</span>
                  {LETTER_TOKENS.map((item) => (
                    <button
                      key={item.token}
                      type="button"
                      onClick={() =>
                        setLetterFormat((prev) =>
                          prev.endsWith("/") || prev === ""
                            ? `${prev}${item.token}`
                            : `${prev}/${item.token}`,
                        )
                      }
                      className="tactile-press min-h-[34px] cursor-pointer rounded-full border border-hair bg-canvas px-3 font-mono text-[11px] font-medium text-ink hover:border-indigo/40 hover:bg-indigo-soft hover:text-indigo-dark"
                    >
                      {item.token}{" "}
                      <span className="font-sans text-muted">
                        ({item.label})
                      </span>
                    </button>
                  ))}
                </div>

                <div className="rounded-2xl border border-[#c7d2fe] bg-indigo-soft px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-dark">
                    Pratinjau Nomor Surat
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold text-ink">
                    {formatLetterPreview(letterFormat || "{no}/OSIS/{tahun}")}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-hair/70 pt-5">
                <div>
                  <h3 className="font-display text-sm font-bold text-ink">
                    Urutan Persetujuan Dokumen (approval_steps_json)
                  </h3>
                  <p className="mt-0.5 text-xs text-muted">
                    Dokumen akan bergerak berurutan dari kiri ke kanan sebelum
                    berstatus Disetujui.
                  </p>
                </div>

                <input
                  type="hidden"
                  name="approvalStepsJson"
                  value={JSON.stringify(approvalSteps)}
                />

                <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-hair bg-canvas p-3.5">
                  <Badge>DRAFT</Badge>
                  {approvalSteps.map((step) => (
                    <span
                      key={step}
                      className="inline-flex items-center gap-1.5"
                    >
                      <span className="text-xs text-muted">→</span>
                      <Badge variant="indigo">{formatRoleLabel(step)}</Badge>
                    </span>
                  ))}
                  <span className="text-xs text-muted">→</span>
                  <Badge variant="mint">DISETUJUI</Badge>
                </div>

                <div className="flex flex-col gap-2">
                  {approvalSteps.map((step, index) => (
                    <div
                      key={step}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-hair bg-paper px-3.5 py-2.5 shadow-[var(--shadow-sm)]"
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-indigo-soft font-display text-xs font-bold text-indigo-dark tabular-nums">
                          {index + 1}
                        </span>
                        <div>
                          <p className="font-display text-sm font-bold text-ink">
                            {formatRoleLabel(step)}
                          </p>
                          <p className="font-mono text-[11px] text-muted">
                            {step}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={index === 0}
                          onClick={() => moveStep(index, -1)}
                          aria-label={`Pindahkan ${formatRoleLabel(step)} ke atas`}
                        >
                          ↑ Naik
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={index === approvalSteps.length - 1}
                          onClick={() => moveStep(index, 1)}
                          aria-label={`Pindahkan ${formatRoleLabel(step)} ke bawah`}
                        >
                          ↓ Turun
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={approvalSteps.length <= 1}
                          onClick={() => removeStep(index)}
                          aria-label={`Hapus tahap ${formatRoleLabel(step)}`}
                        >
                          Hapus
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                {availableStepsToAdd.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs text-muted">Tambah tahap:</span>
                    {availableStepsToAdd.map((step) => (
                      <Button
                        key={step}
                        size="sm"
                        variant="outline"
                        onClick={() => addStep(step)}
                      >
                        + {formatRoleLabel(step)}
                      </Button>
                    ))}
                  </div>
                )}
              </div>

              <FeedbackBanner state={workflowState} />

              <div className="flex justify-end border-t border-hair/70 pt-4">
                <Button
                  type="submit"
                  variant="primary"
                  loading={isWorkflowPending}
                >
                  Simpan Format &amp; Alur Approval
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* TAB 4: Generator Kode Undangan Divisi */}
      {activeTab === "undangan" && (
        <Card>
          <CardHeader>
            <CardTitle>Kode Undangan Divisi</CardTitle>
            <CardDescription>
              Buat kode bertanda tangan dan berbatas waktu agar pengurus baru
              dapat bergabung langsung melalui halaman{" "}
              <code className="font-mono">/login</code> tanpa registrasi publik
              terbuka.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <form action={submitInvite} className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Select name="divisionId" label="Target Seksi Bidang" defaultValue="">
                  <option value="">Lintas Divisi (BPH / MPK)</option>
                  {activeDivisions.map((div) => (
                    <option key={div.id} value={div.id}>
                      {div.code} — {div.name}
                    </option>
                  ))}
                </Select>

                <Select name="role" label="Peran yang Diberikan" defaultValue="MEMBER">
                  <option value="MEMBER">Anggota (MEMBER)</option>
                  <option value="SEKBID_LEAD">Ketua Sekbid (SEKBID_LEAD)</option>
                  <option value="BPH">BPH</option>
                  <option value="MPK">MPK</option>
                </Select>

                <Select
                  name="expiresInDays"
                  label="Masa Berlaku"
                  defaultValue="7"
                >
                  <option value="1">1 Hari</option>
                  <option value="3">3 Hari</option>
                  <option value="7">7 Hari</option>
                  <option value="14">14 Hari</option>
                  <option value="30">30 Hari</option>
                </Select>
              </div>

              <FeedbackBanner state={inviteState} />

              <div className="flex justify-end">
                <Button type="submit" variant="mint" loading={isInvitePending}>
                  Buat Kode Undangan
                </Button>
              </div>
            </form>

            {inviteState.code && (
              <div className="flex flex-col gap-3 rounded-2xl border border-mint/30 bg-mint-soft p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-mint-dark">
                    Kode Siap Dibagikan
                  </span>
                  <Badge variant="mint">
                    Berlaku s.d. {inviteState.expiresAtLabel}
                  </Badge>
                </div>
                <p className="text-xs text-ink-2">
                  Target: <strong>{inviteState.divisionLabel}</strong> · Peran:{" "}
                  <strong>{formatRoleLabel(inviteState.roleLabel ?? "")}</strong>
                </p>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <code className="flex-1 overflow-x-auto rounded-xl border border-mint/30 bg-paper px-3.5 py-2.5 font-mono text-xs text-ink">
                    {inviteState.code}
                  </code>
                  <Button
                    variant="ink"
                    size="md"
                    onClick={() => copyText(inviteState.code ?? "", "code")}
                  >
                    {copiedField === "code" ? "Tersalin" : "Salin Kode"}
                  </Button>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <span className="flex-1 truncate font-mono text-[11px] text-mint-dark">
                    {inviteSharePath}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      copyText(
                        `${window.location.origin}${inviteSharePath}`,
                        "link",
                      )
                    }
                  >
                    {copiedField === "link"
                      ? "Tautan Tersalin"
                      : "Salin Tautan Gabung"}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
