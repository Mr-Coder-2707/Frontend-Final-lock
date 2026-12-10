"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  apiRequest,
  authRequest,
  AuthApiError,
  jsonBody,
  type CreatedInvitation,
  type Employee,
  type Invitation,
  type UserProfile,
} from "../lib/auth-api";
import { getSupabaseClient } from "../lib/supabase";
import {
  getBatchStatus,
  retryUpload,
  uploadFile,
  type UploadBatchStatus,
} from "../src/services/uploads";

type RegistrationRole = "admin" | "employee";
type AuthMode = "sign_in" | "sign_up";
type CompanyDocument = {
  document_id: string;
  filename: string;
  file_type: string;
  document_status: string;
  rag_eligibility: { eligible: boolean; reason_code?: string };
};

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileChecked, setProfileChecked] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("sign_in");
  const [registrationRole, setRegistrationRole] = useState<RegistrationRole>("admin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [sector, setSector] = useState("");
  const [taxNumber, setTaxNumber] = useState("");
  const [employeeCount, setEmployeeCount] = useState("1");
  const [facilityNumbers, setFacilityNumbers] = useState("");
  const [invitationCode, setInvitationCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [batch, setBatch] = useState<UploadBatchStatus | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [createdInvitation, setCreatedInvitation] = useState<CreatedInvitation | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [companyDocuments, setCompanyDocuments] = useState<CompanyDocument[]>([]);
  const [selectedReport, setSelectedReport] = useState<{ filename: string; contents: string } | null>(null);
  const [inviteExpiry, setInviteExpiry] = useState("7");
  const [inviteUses, setInviteUses] = useState("1");
  const [savingCompany, setSavingCompany] = useState(false);

  async function loadProfile(accessToken: string) {
    try {
      const current = await authRequest<UserProfile>(accessToken, "me");
      setProfile(current);
      setProfileChecked(true);
      setFullName(current.full_name);
      setCompanyName(current.company.name);
      setSector(current.company.sector);
      setTaxNumber(current.company.tax_registration_number);
      setEmployeeCount(String(current.company.employee_count));
      setFacilityNumbers(current.company.facility_numbers.join("\n"));
      setError(null);
    } catch (caught) {
      if (caught instanceof AuthApiError && caught.status === 404) {
        setProfile(null);
        setProfileChecked(true);
        setError(null);
        return;
      }
      setError(caught instanceof Error ? caught.message : "Could not load your account.");
    }
  }

  async function loadCompanyDocuments(accessToken: string) {
    const result = await apiRequest<{ items: CompanyDocument[]; next_cursor: string | null }>(
      accessToken,
      "v1/documents",
    );
    setCompanyDocuments(result.items);
  }

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    async function initializeAuth() {
      try {
        const supabase = getSupabaseClient();
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (active) {
          setSession(data.session);
          setProfileChecked(!data.session);
          setFullName(data.session?.user.user_metadata.full_name ?? "");
          if (data.session) await loadProfile(data.session.access_token);
          setAuthReady(true);
        }
        const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
          if (!active) return;
          setSession(nextSession);
          if (!nextSession) {
            setProfile(null);
            setProfileChecked(false);
            return;
          }
          setProfileChecked(false);
          window.setTimeout(() => {
            if (active) void loadProfile(nextSession.access_token);
          }, 0);
        });
        unsubscribe = () => listener.subscription.unsubscribe();
      } catch (caught) {
        if (active) {
          setError(caught instanceof Error ? caught.message : "Supabase authentication is unavailable.");
          setAuthReady(true);
        }
      }
    }

    void initializeAuth();
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (!session || !profile) return;
    const token = session.access_token;
    void loadCompanyDocuments(token).catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : "Could not load company records.");
    });
    if (profile.role !== "admin") return;
    void Promise.all([
      authRequest<{ items: Invitation[] }>(token, "invitations"),
      authRequest<{ items: Employee[] }>(token, "employees"),
    ]).then(([invitationData, employeeData]) => {
      setInvitations(invitationData.items);
      setEmployees(employeeData.items);
    }).catch((caught: unknown) => {
      setError(caught instanceof Error ? caught.message : "Could not load company administration data.");
    });
  }, [session, profile]);

  function registrationBody() {
    if (registrationRole === "employee") {
      return {
        path: "register/employee",
        body: { full_name: fullName.trim(), invitation_code: invitationCode.trim() },
      };
    }
    return {
      path: "register/admin",
      body: {
        full_name: fullName.trim(),
        company_name: companyName.trim(),
        sector: sector.trim(),
        tax_registration_number: taxNumber.trim(),
        employee_count: Number(employeeCount),
        facility_numbers: facilityNumbers.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      },
    };
  }

  async function completeRegistration(accessToken: string) {
    const registration = registrationBody();
    const registered = await authRequest<UserProfile>(
      accessToken,
      registration.path,
      { method: "POST", body: jsonBody(registration.body) },
    );
    setProfile(registered);
    setProfileChecked(true);
    setCompanyName(registered.company.name);
    setSector(registered.company.sector);
    setTaxNumber(registered.company.tax_registration_number);
    setEmployeeCount(String(registered.company.employee_count));
    setFacilityNumbers(registered.company.facility_numbers.join("\n"));
    setMessage("Your company account is ready.");
    setError(null);
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const supabase = getSupabaseClient();
      if (authMode === "sign_in") {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        setSession(data.session);
        await loadProfile(data.session.access_token);
        return;
      }
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (signUpError) throw signUpError;
      if (data.session) {
        setSession(data.session);
        await completeRegistration(data.session.access_token);
      } else {
        setMessage("Confirm your email, then sign in to finish setting up your company account.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Authentication failed.");
    }
  }

  async function completePendingRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setError(null);
    try {
      await completeRegistration(session.access_token);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not finish account registration.");
    }
  }

  async function signOut() {
    try {
      const { error: signOutError } = await getSupabaseClient().auth.signOut();
      if (signOutError) throw signOutError;
      setSession(null);
      setProfile(null);
      setProfileChecked(false);
      setBatch(null);
      setCompanyDocuments([]);
      setSelectedReport(null);
      setMessage(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign out.");
    }
  }

  async function uploadSelectedFiles() {
    if (!session || !selectedFiles.length) {
      setError("Choose at least one file before uploading.");
      return;
    }
    setUploading(true);
    setError(null);
    const batchId = crypto.randomUUID();
    setBatch({
      batch_id: batchId,
      status: "processing",
      total_files: selectedFiles.length,
      completed_files: 0,
      failed_files: 0,
      files: selectedFiles.map((file, index) => ({
        file_id: `${batchId}-${index}`,
        batch_id: batchId,
        filename: file.name,
        status: "pending",
        progress: 0,
      })),
    });
    try {
      await Promise.all(selectedFiles.map(async (file, index) => {
        try {
          const queued = await uploadFile(file, batchId, session.access_token, (progress) => setBatch((current) => current ? {
            ...current,
            files: current.files.map((item, itemIndex) =>
              itemIndex === index ? { ...item, progress, status: "uploading" } : item),
          } : current));
          setBatch((current) => current ? {
            ...current,
            files: current.files.map((item, itemIndex) =>
              itemIndex === index ? { ...item, file_id: queued.file_id, status: "processing", progress: 100 } : item),
          } : current);
        } catch (caught) {
          setBatch((current) => current ? {
            ...current,
            failed_files: current.failed_files + 1,
            files: current.files.map((item, itemIndex) =>
              itemIndex === index ? { ...item, status: "failed", progress: 100, error: caught instanceof Error ? caught.message : "Upload failed." } : item),
          } : current);
        }
      }));
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const current = await getBatchStatus(batchId, session.access_token);
        setBatch(current);
        if (current.status !== "processing") break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      await loadCompanyDocuments(session.access_token);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load upload status.");
    } finally {
      setUploading(false);
    }
  }

  async function retryFailedFile(fileId: string) {
    if (!batch || !session) return;
    try {
      await retryUpload(fileId, session.access_token);
      setBatch(await getBatchStatus(batch.batch_id, session.access_token));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Retry failed.");
    }
  }

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setError(null);
    try {
      const created = await authRequest<CreatedInvitation>(
        session.access_token,
        "invitations",
        {
          method: "POST",
          body: jsonBody({
            expires_in_days: Number(inviteExpiry),
            max_uses: Number(inviteUses),
          }),
        },
      );
      setCreatedInvitation(created);
      const result = await authRequest<{ items: Invitation[] }>(session.access_token, "invitations");
      setInvitations(result.items);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create invitation.");
    }
  }

  async function revokeInvitation(invitationId: string) {
    if (!session) return;
    try {
      await authRequest<void>(session.access_token, `invitations/${invitationId}`, { method: "DELETE" });
      const result = await authRequest<{ items: Invitation[] }>(session.access_token, "invitations");
      setInvitations(result.items);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not revoke invitation.");
    }
  }

  async function changeEmployeeStatus(employee: Employee) {
    if (!session) return;
    try {
      const updated = await authRequest<Employee>(
        session.access_token,
        `employees/${employee.user_id}`,
        { method: "PATCH", body: jsonBody({ active: !employee.is_active }) },
      );
      setEmployees((current) => current.map((item) => item.user_id === updated.user_id ? updated : item));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update employee access.");
    }
  }

  async function saveCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setSavingCompany(true);
    setError(null);
    try {
      const updated = await authRequest<UserProfile["company"]>(
        session.access_token,
        "company",
        {
          method: "PUT",
          body: jsonBody({
            company_name: companyName.trim(),
            sector: sector.trim(),
            tax_registration_number: taxNumber.trim(),
            employee_count: Number(employeeCount),
            facility_numbers: facilityNumbers.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
          }),
        },
      );
      setProfile((current) => current ? { ...current, company: updated } : current);
      setMessage("Company details saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save company details.");
    } finally {
      setSavingCompany(false);
    }
  }

  async function viewCompanyReport(document: CompanyDocument) {
    if (!session) return;
    setError(null);
    try {
      const contents = await apiRequest<unknown>(
        session.access_token,
        `v1/documents/${encodeURIComponent(document.document_id)}/ingestion-result`,
      );
      setSelectedReport({
        filename: document.filename,
        contents: JSON.stringify(contents, null, 2),
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load this report.");
    }
  }

  if (!authReady) return <main><p>Connecting to Supabase...</p></main>;

  if (!session) {
    return (
      <main>
        <h1>Carbo Guard</h1>
        <p>Secure carbon management for your company.</p>
        <div className="tabs" role="group" aria-label="Authentication mode">
          <button type="button" aria-pressed={authMode === "sign_in"} onClick={() => setAuthMode("sign_in")}>Sign in</button>
          <button type="button" aria-pressed={authMode === "sign_up"} onClick={() => setAuthMode("sign_up")}>Create account</button>
        </div>
        {authMode === "sign_up" ? (
          <div className="tabs" role="group" aria-label="Account role">
            <button type="button" aria-pressed={registrationRole === "admin"} onClick={() => setRegistrationRole("admin")}>Register a company</button>
            <button type="button" aria-pressed={registrationRole === "employee"} onClick={() => setRegistrationRole("employee")}>Join a company</button>
          </div>
        ) : null}
        <form className="form-grid" onSubmit={(event) => void submitAuth(event)}>
          {authMode === "sign_up" ? (
            <label>Full name<input required minLength={2} value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
          ) : null}
          <label>Email<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Password<input required type="password" minLength={8} autoComplete={authMode === "sign_in" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          {authMode === "sign_up" && registrationRole === "admin" ? (
            <>
              <label>Company name<input required minLength={2} value={companyName} onChange={(event) => setCompanyName(event.target.value)} /></label>
              <label>Sector<input required value={sector} onChange={(event) => setSector(event.target.value)} /></label>
              <label>Tax registration number<input required value={taxNumber} onChange={(event) => setTaxNumber(event.target.value)} /></label>
              <label>Number of employees<input required type="number" min="1" value={employeeCount} onChange={(event) => setEmployeeCount(event.target.value)} /></label>
              <label>Facility numbers <span className="hint">(one per line)</span><textarea required rows={3} value={facilityNumbers} onChange={(event) => setFacilityNumbers(event.target.value)} /></label>
            </>
          ) : null}
          {authMode === "sign_up" && registrationRole === "employee" ? (
            <label>Invitation code<input required autoComplete="one-time-code" value={invitationCode} onChange={(event) => setInvitationCode(event.target.value)} /></label>
          ) : null}
          <button type="submit">{authMode === "sign_in" ? "Sign in" : "Create account"}</button>
        </form>
        {error ? <p className="status error" role="alert">{error}</p> : null}
        {message ? <p className="status" role="status">{message}</p> : null}
      </main>
    );
  }

  if (!profileChecked) {
    return (
      <main>
        <p>{error ?? "Loading your company profile..."}</p>
        {error ? <button type="button" onClick={() => void loadProfile(session.access_token)}>Retry</button> : null}
        <button type="button" onClick={() => void signOut()}>Sign out</button>
      </main>
    );
  }

  if (!profile) {
    return (
      <main>
        <header className="page-header">
          <div><h1>Finish setting up your account</h1><p>{session.user.email}</p></div>
          <button type="button" onClick={() => void signOut()}>Sign out</button>
        </header>
        <div className="tabs" role="group" aria-label="Account role">
          <button type="button" aria-pressed={registrationRole === "admin"} onClick={() => setRegistrationRole("admin")}>Register a company</button>
          <button type="button" aria-pressed={registrationRole === "employee"} onClick={() => setRegistrationRole("employee")}>Join a company</button>
        </div>
        <form className="form-grid" onSubmit={(event) => void completePendingRegistration(event)}>
          <label>Full name<input required minLength={2} value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
          {registrationRole === "admin" ? (
            <>
              <label>Company name<input required minLength={2} value={companyName} onChange={(event) => setCompanyName(event.target.value)} /></label>
              <label>Sector<input required value={sector} onChange={(event) => setSector(event.target.value)} /></label>
              <label>Tax registration number<input required value={taxNumber} onChange={(event) => setTaxNumber(event.target.value)} /></label>
              <label>Number of employees<input required type="number" min="1" value={employeeCount} onChange={(event) => setEmployeeCount(event.target.value)} /></label>
              <label>Facility numbers <span className="hint">(one per line)</span><textarea required rows={3} value={facilityNumbers} onChange={(event) => setFacilityNumbers(event.target.value)} /></label>
            </>
          ) : (
            <label>Invitation code<input required value={invitationCode} onChange={(event) => setInvitationCode(event.target.value)} /></label>
          )}
          <button type="submit">Complete registration</button>
        </form>
        {error ? <p className="status error" role="alert">{error}</p> : null}
      </main>
    );
  }

  return (
    <main className="workspace">
      <header className="page-header">
        <div>
          <h1>{profile.company.name}</h1>
          <p>Signed in as {profile.full_name} | {profile.role}</p>
        </div>
        <button type="button" onClick={() => void signOut()}>Sign out</button>
      </header>
      {error ? <p className="status error" role="alert">{error}</p> : null}
      {message ? <p className="status" role="status">{message}</p> : null}
      <section className="panel">
        <h2>Company information</h2>
        <form className="form-grid" onSubmit={(event) => void saveCompany(event)}>
          <label>Company name<input required readOnly={profile.role !== "admin"} value={companyName} onChange={(event) => setCompanyName(event.target.value)} /></label>
          <label>Sector<input required readOnly={profile.role !== "admin"} value={sector} onChange={(event) => setSector(event.target.value)} /></label>
          <label>Tax registration number<input required readOnly={profile.role !== "admin"} value={taxNumber} onChange={(event) => setTaxNumber(event.target.value)} /></label>
          <label>Number of employees<input required type="number" min="1" readOnly={profile.role !== "admin"} value={employeeCount} onChange={(event) => setEmployeeCount(event.target.value)} /></label>
          <label>Facility numbers <span className="hint">(one per line)</span><textarea required readOnly={profile.role !== "admin"} rows={3} value={facilityNumbers} onChange={(event) => setFacilityNumbers(event.target.value)} /></label>
          {profile.role === "admin" ? <button type="submit" disabled={savingCompany}>{savingCompany ? "Saving..." : "Save company details"}</button> : null}
        </form>
      </section>
      {profile.role === "admin" ? (
        <section className="panel">
          <h2>Employee invitations</h2>
          <form className="inline-form" onSubmit={(event) => void createInvitation(event)}>
            <label>Expires in days<input type="number" min="1" max="365" value={inviteExpiry} onChange={(event) => setInviteExpiry(event.target.value)} /></label>
            <label>Maximum uses<input type="number" min="1" value={inviteUses} onChange={(event) => setInviteUses(event.target.value)} /></label>
            <button type="submit">Generate invitation</button>
          </form>
          {createdInvitation ? (
            <p className="status">Copy this code now; it will not be shown again: <code>{createdInvitation.code}</code></p>
          ) : null}
          {invitations.map((invite) => (
            <div className="list-row" key={invite.invitation_id}>
              <span>{invite.uses}/{invite.max_uses} uses · expires {new Date(invite.expires_at).toLocaleDateString()}</span>
              {invite.revoked_at ? <strong>Revoked</strong> : (
                <button type="button" onClick={() => void revokeInvitation(invite.invitation_id)}>Revoke</button>
              )}
            </div>
          ))}
        </section>
      ) : null}
      {profile.role === "admin" ? (
        <section className="panel">
          <h2>Employees</h2>
          {employees.map((employee) => (
            <div className="list-row" key={employee.user_id}>
              <span><strong>{employee.full_name}</strong> · {employee.email}</span>
              <span>{employee.is_active ? "Active" : "Deactivated"}</span>
              <button type="button" disabled={employee.role === "admin"} onClick={() => void changeEmployeeStatus(employee)}>
                {employee.is_active ? "Deactivate" : "Reactivate"}
              </button>
            </div>
          ))}
        </section>
      ) : null}
      <section className="panel">
        <div className="page-header">
          <h2>Company records and reports</h2>
          <button type="button" onClick={() => void loadCompanyDocuments(session.access_token)}>Refresh records</button>
        </div>
        {companyDocuments.length ? companyDocuments.map((document) => (
          <div className="list-row" key={document.document_id}>
            <span><strong>{document.filename}</strong> | {document.document_status}</span>
            {document.rag_eligibility.eligible ? (
              <button type="button" onClick={() => void viewCompanyReport(document)}>View report</button>
            ) : (
              <span className="hint">{document.rag_eligibility.reason_code ?? "Report not ready"}</span>
            )}
          </div>
        )) : <p>No company records yet.</p>}
        {selectedReport ? (
          <div className="report">
            <h3>{selectedReport.filename}</h3>
            <pre className="report-content">{selectedReport.contents}</pre>
          </div>
        ) : null}
      </section>
      <section className="panel">
        <h2>Upload company records</h2>
        <div className="upload-panel">
          <label
            className="upload-dropzone"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              setSelectedFiles(Array.from(event.dataTransfer.files));
            }}
          >
            Upload one or more non-video files
            <input type="file" multiple onChange={(event) => setSelectedFiles(Array.from(event.target.files ?? []))} />
          </label>
          <button type="button" onClick={() => void uploadSelectedFiles()} disabled={uploading}>
            {uploading ? "Uploading..." : "Upload files"}
          </button>
        </div>
        {batch ? (
          <div className="report" aria-live="polite">
            <h3>Upload batch: {batch.status}</h3>
            <p>{batch.completed_files} completed, {batch.failed_files} failed of {batch.total_files}.</p>
            {batch.files.map((file) => (
              <div key={file.file_id} className="upload-row">
                <strong>{file.filename}</strong>
                <progress max="100" value={file.progress} />
                <span>{file.status} ({file.progress}%)</span>
                {file.status === "failed" ? <button type="button" onClick={() => void retryFailedFile(file.file_id)}>Retry</button> : null}
                {file.error ? <span className="error">{file.error}</span> : null}
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </main>
  );
}
