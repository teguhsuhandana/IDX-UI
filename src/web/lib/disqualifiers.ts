export type Evidence = { source: string; url?: string; publishedAt: string; note?: string };
export type DisqualifierState = "TRIGGERED" | "CLEAR" | "UNKNOWN" | "RECOVERY_PENDING" | "RECOVERY_PROVEN_RESCORE_REQUIRED";
export type DisqualifierId =
  | "AUDITOR_OPINION" | "GOING_CONCERN" | "FRAUD" | "DILUTIVE_RIGHTS_ISSUE"
  | "FORCED_DELISTING_OR_SUSPENSION" | "DEBT_DEFAULT" | "DEBT_FUNDED_DIVIDEND";
export type Check<T> = { value: T | null; evidence: Evidence[]; recovery?: Record<string, unknown> };
export type DisqualifierInput = {
  asOf: string;
  auditorOpinion: Check<"UNQUALIFIED" | "QUALIFIED" | "ADVERSE" | "DISCLAIMER">;
  goingConcern: Check<boolean> & { recovery?: { liquiditySolvencyImprovedQuarterly: [boolean, boolean] | null; auditorRemovedInNextAnnual: boolean | null } };
  officialFraudFinding: Check<boolean> & { recovery?: { caseClosed: boolean | null; cleanQuartersAfterResolution: number | null; fullRescreenApproved: boolean | null } };
  rightsIssues: { date: string; proceedsGeneratedRoiAboveWaccWithin12Months: boolean | null; evidence: Evidence[] }[] | null;
  forcedSuspension: Check<{ days: number; reasonIsViolation: boolean; relistedOrOfficiallyLifted: boolean; normalQuarterlyReportsAfterLift: number }>;
  debtDefault: Check<boolean> & { recovery?: { creditorApprovedRestructuring: boolean | null; compliantPaymentQuarters: number | null } };
  dividends: { date: string; paid: boolean; fundedPurelyByNewDebt: boolean | null; cfoDividendCoverage: number | null; evidence: Evidence[] }[] | null;
};
export type DisqualifierResult = { id: DisqualifierId; label: string; state: DisqualifierState; reason: string; evidence: Evidence[] };
const validDate = (s: string) => Number.isFinite(Date.parse(s));
const withinDays = (date: string, asOf: string, days: number) =>
  validDate(date) && Date.parse(date) <= Date.parse(asOf) &&
  Date.parse(asOf) - Date.parse(date) <= days * 86400000;
const ev = (items: Evidence[] | null | undefined) => items ?? [];
function result(id: DisqualifierId, label: string, state: DisqualifierState, reason: string, evidence: Evidence[] = []): DisqualifierResult {
  return { id, label, state, reason, evidence };
}
export function evaluateDisqualifiers(input: DisqualifierInput): {
  overall: "AVOID" | "DATA_TIDAK_CUKUP" | "RE_SCREEN_REQUIRED" | "NO_TRIGGER_DETECTED";
  results: DisqualifierResult[];
} {
  if (!validDate(input.asOf)) throw new Error("asOf harus berupa tanggal ISO yang valid");
  const out: DisqualifierResult[] = [];
  const a = input.auditorOpinion;
  out.push(!a.value
    ? result("AUDITOR_OPINION", "Opini auditor", "UNKNOWN", "Opini auditor belum tersedia.", ev(a.evidence))
    : a.value === "UNQUALIFIED"
      ? result("AUDITOR_OPINION", "Opini auditor", "CLEAR", "Opini wajar tanpa pengecualian.", ev(a.evidence))
      : result("AUDITOR_OPINION", "Opini auditor", "TRIGGERED", `Opini auditor ${a.value}; otomatis AVOID sampai laporan tahunan berikutnya beropini wajar tanpa pengecualian.`, ev(a.evidence)));

  const g = input.goingConcern;
  if (g.value === null) out.push(result("GOING_CONCERN", "Going concern", "UNKNOWN", "Status going concern auditor belum diverifikasi.", ev(g.evidence)));
  else if (!g.value) out.push(result("GOING_CONCERN", "Going concern", "CLEAR", "Tidak ada pernyataan going concern eksplisit dari auditor.", ev(g.evidence)));
  else {
    const r = g.recovery;
    const recovered = r?.liquiditySolvencyImprovedQuarterly?.every(Boolean) && r?.auditorRemovedInNextAnnual === true;
    out.push(result("GOING_CONCERN", "Going concern", recovered ? "RECOVERY_PROVEN_RESCORE_REQUIRED" : "TRIGGERED",
      recovered ? "Bukti pemulihan memenuhi dua kuartal berturut-turut dan pencabutan auditor; wajib rescreen penuh dari nol." : "Auditor menyatakan going concern doubt. Pemulihan belum terbukti lengkap.", ev(g.evidence)));
  }

  const f = input.officialFraudFinding;
  if (f.value === null) out.push(result("FRAUD", "Fraud/manipulasi resmi", "UNKNOWN", "Pemeriksaan temuan resmi OJK/BEI/penegak hukum belum lengkap.", ev(f.evidence)));
  else if (!f.value) out.push(result("FRAUD", "Fraud/manipulasi resmi", "CLEAR", "Tidak ditemukan temuan resmi dalam cakupan data yang diperiksa.", ev(f.evidence)));
  else {
    const r = f.recovery;
    const recovered = r?.caseClosed === true && (r.cleanQuartersAfterResolution ?? 0) >= 4 && r?.fullRescreenApproved === true;
    out.push(result("FRAUD", "Fraud/manipulasi resmi", recovered ? "RECOVERY_PROVEN_RESCORE_REQUIRED" : "TRIGGERED",
      recovered ? "Kasus tuntas, empat kuartal bersih dan persetujuan rescreen tersedia; wajib analisis penuh dari nol." : "Temuan resmi fraud/manipulasi. Tidak ada pemulihan otomatis; minimal empat kuartal setelah kasus tuntas dan rescreen penuh.", ev(f.evidence)));
  }

  const rights = input.rightsIssues;
  if (!rights) out.push(result("DILUTIVE_RIGHTS_ISSUE", "Rights issue dilutif berulang", "UNKNOWN", "Riwayat rights issue 36 bulan belum tersedia."));
  else {
    const recent = rights.filter(x => withinDays(x.date, input.asOf, 36 * 30.4375));
    const dilutive = recent.filter(x => x.proceedsGeneratedRoiAboveWaccWithin12Months === false);
    const uncertain = recent.some(x => x.proceedsGeneratedRoiAboveWaccWithin12Months === null);
    const lastIssue = [...rights].sort((x,y) => Date.parse(y.date)-Date.parse(x.date))[0];
    const recoveryProven = recent.length < 2 && !!lastIssue &&
      !withinDays(lastIssue.date, input.asOf, 36 * 30.4375) &&
      lastIssue.proceedsGeneratedRoiAboveWaccWithin12Months === true;
    out.push(dilutive.length >= 2
      ? result("DILUTIVE_RIGHTS_ISSUE", "Rights issue dilutif berulang", "TRIGGERED", `${dilutive.length} rights issue dalam 36 bulan tidak menghasilkan ROIC > WACC dalam 12 bulan.`, recent.flatMap(x => x.evidence))
      : uncertain
        ? result("DILUTIVE_RIGHTS_ISSUE", "Rights issue dilutif berulang", "UNKNOWN", "Bukti hasil penggunaan dana rights issue belum lengkap.", recent.flatMap(x => x.evidence))
        : recoveryProven
          ? result("DILUTIVE_RIGHTS_ISSUE", "Rights issue dilutif berulang", "RECOVERY_PROVEN_RESCORE_REQUIRED", "36 bulan tanpa rights issue baru dan rights issue terakhir terbukti menghasilkan ROIC > WACC; wajib rescreen penuh.", rights.flatMap(x => x.evidence))
          : rights.length && lastIssue?.proceedsGeneratedRoiAboveWaccWithin12Months === false && recent.length < 2
            ? result("DILUTIVE_RIGHTS_ISSUE", "Rights issue dilutif berulang", "RECOVERY_PENDING", "Riwayat rights issue sebelumnya belum memenuhi bukti hasil ROIC > WACC; status pemulihan belum terbukti.", rights.flatMap(x => x.evidence))
            : result("DILUTIVE_RIGHTS_ISSUE", "Rights issue dilutif berulang", "CLEAR", "Tidak ada dua rights issue dilutif yang terbukti dalam 36 bulan.", recent.flatMap(x => x.evidence)));
  }

  const s = input.forcedSuspension;
  if (!s.value) out.push(result("FORCED_DELISTING_OR_SUSPENSION", "Forced delisting/suspensi", "UNKNOWN", "Status suspensi dan penyebabnya belum diverifikasi.", ev(s.evidence)));
  else {
    const x = s.value;
    const trigger = x.reasonIsViolation && x.days > 90;
    const recovered = trigger && x.relistedOrOfficiallyLifted && x.normalQuarterlyReportsAfterLift >= 2;
    out.push(!trigger
      ? result("FORCED_DELISTING_OR_SUSPENSION", "Forced delisting/suspensi", "CLEAR", "Tidak memenuhi suspensi >90 hari kalender akibat pelanggaran.", ev(s.evidence))
      : result("FORCED_DELISTING_OR_SUSPENSION", "Forced delisting/suspensi", recovered ? "RECOVERY_PROVEN_RESCORE_REQUIRED" : "TRIGGERED",
        recovered ? "Suspensi resmi dicabut/relisting dan dua laporan kuartalan normal terbit; wajib rescreen penuh." : "Suspensi >90 hari akibat pelanggaran. Pemulihan mensyaratkan pencabutan resmi dan dua laporan kuartalan normal.", ev(s.evidence)));
  }

  const d = input.debtDefault;
  if (d.value === null) out.push(result("DEBT_DEFAULT", "Gagal bayar utang", "UNKNOWN", "Status default belum diverifikasi.", ev(d.evidence)));
  else if (!d.value) out.push(result("DEBT_DEFAULT", "Gagal bayar utang", "CLEAR", "Tidak ada default yang terkonfirmasi.", ev(d.evidence)));
  else {
    const r = d.recovery;
    const recovered = r?.creditorApprovedRestructuring === true && (r?.compliantPaymentQuarters ?? 0) >= 4;
    out.push(result("DEBT_DEFAULT", "Gagal bayar utang", recovered ? "RECOVERY_PROVEN_RESCORE_REQUIRED" : "TRIGGERED",
      recovered ? "Restrukturisasi disetujui kreditur dan empat kuartal pembayaran patuh; wajib rescreen penuh." : "Default terkonfirmasi. Pemulihan mensyaratkan persetujuan restrukturisasi dan empat kuartal pembayaran patuh.", ev(d.evidence)));
  }

  const divs = input.dividends;
  if (!divs) out.push(result("DEBT_FUNDED_DIVIDEND", "Dividen dibiayai utang", "UNKNOWN", "Data sumber pembayaran dividen dan CFO coverage belum tersedia."));
  else {
    const paid = divs.filter(x => x.paid).sort((x,y) => Date.parse(y.date)-Date.parse(x.date));
    const pair = paid.slice(0,2);
    const triggered = pair.length === 2 && pair.every(x => x.fundedPurelyByNewDebt === true);
    const recovered = paid.slice(0,4).length >= 4 && paid.slice(0,2).every(x => x.fundedPurelyByNewDebt === false && (x.cfoDividendCoverage ?? 0) > 1);
    const unknown = paid.length > 0 && (pair.length < 2 || pair.some(x => x.fundedPurelyByNewDebt === null));
    out.push(triggered
      ? result("DEBT_FUNDED_DIVIDEND", "Dividen dibiayai utang", "TRIGGERED", "Dua periode dividen berturut-turut terbukti murni dibiayai utang baru.", pair.flatMap(x=>x.evidence))
      : recovered
        ? result("DEBT_FUNDED_DIVIDEND", "Dividen dibiayai utang", "RECOVERY_PROVEN_RESCORE_REQUIRED", "Dua periode berikutnya dibayar dari CFO dengan coverage >1x; wajib rescreen penuh.", paid.slice(0,4).flatMap(x=>x.evidence))
        : unknown
          ? result("DEBT_FUNDED_DIVIDEND", "Dividen dibiayai utang", "UNKNOWN", "Dua periode dividen terakhir belum cukup bukti untuk menyimpulkan sumber pendanaan.", pair.flatMap(x=>x.evidence))
          : result("DEBT_FUNDED_DIVIDEND", "Dividen dibiayai utang", "CLEAR", "Tidak ada dua periode berturut-turut yang terbukti murni dibiayai utang.", pair.flatMap(x=>x.evidence)));
  }

  const states = out.map(x => x.state);
  const active = states.includes("TRIGGERED") || states.includes("RECOVERY_PENDING");
  const unknown = states.includes("UNKNOWN");
  const rescore = states.includes("RECOVERY_PROVEN_RESCORE_REQUIRED");
  return { overall: active ? "AVOID" : rescore ? "RE_SCREEN_REQUIRED" : unknown ? "DATA_TIDAK_CUKUP" : "NO_TRIGGER_DETECTED", results: out };
}
