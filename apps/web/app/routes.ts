import { type RouteConfig, index, layout, prefix, route } from '@react-router/dev/routes';

export default [
  index('routes/home.tsx'),
  route('login', 'routes/login.tsx'),
  route('connexion/:slug', 'routes/login.tsx', { id: 'school-login' }),
  route('marque/:slug/:image', 'routes/brand-image.ts'),
  route('logout', 'routes/logout.tsx'),
  route('fichiers/:id', 'routes/fichier.ts'),

  route('mon-bulletin/:slipId', 'routes/mon-dossier/payslip-pdf.ts'),

  // Personnel sans autre espace (surveillant, agent technique…)
  ...prefix('personnel', [
    layout('routes/personnel/layout.tsx', [
      index('routes/mon-dossier/file.tsx', { id: 'personnel-dossier' }),
      route('bulletin/:slipId', 'routes/mon-dossier/payslip.tsx', { id: 'personnel-bulletin' }),
      route('notifications', 'routes/mon-dossier/notifications.tsx', { id: 'personnel-notices' }),
      route('securite', 'routes/shared/security.tsx', { id: 'personnel-security' }),
    ]),
  ]),

  // Enseignant
  ...prefix('enseignant', [
    layout('routes/enseignant/layout.tsx', [
      index('routes/enseignant/dashboard.tsx'),
      route('classes', 'routes/enseignant/classes.tsx'),
      route('emploi-du-temps', 'routes/enseignant/timetable.tsx'),
      route('taches', 'routes/enseignant/tasks.tsx'),
      route('taches/nouvelle', 'routes/enseignant/task-new.tsx'),
      route('taches/:taskId', 'routes/enseignant/task-follow-up.tsx'),
      route('notes', 'routes/enseignant/grades.tsx'),
      route('appreciations', 'routes/enseignant/remarks.tsx'),
      route('appel', 'routes/enseignant/attendance.tsx'),
      route('annonces', 'routes/enseignant/announcements.tsx'),
      route('dossier', 'routes/mon-dossier/file.tsx', { id: 'enseignant-dossier' }),
      route('dossier/bulletin/:slipId', 'routes/mon-dossier/payslip.tsx', {
        id: 'enseignant-bulletin',
      }),
      route('notifications', 'routes/mon-dossier/notifications.tsx', { id: 'enseignant-notices' }),
      route('securite', 'routes/shared/security.tsx', { id: 'enseignant-security' }),
    ]),
  ]),

  // Établissement (administrateur d'école)
  ...prefix('ecole', [
    layout('routes/ecole/layout.tsx', [
      index('routes/ecole/dashboard.tsx'),
      route('utilisateurs', 'routes/ecole/users.tsx'),
      route('personnel', 'routes/ecole/staff.tsx'),
      route('personnel/nouveau', 'routes/ecole/staff-new.tsx'),
      route('personnel/import', 'routes/ecole/staff-import.tsx'),
      route('personnel/:staffId', 'routes/ecole/staff-member.tsx'),
      route('recrutement', 'routes/ecole/recruitment.tsx'),
      route('recrutement/:applicationId', 'routes/ecole/application.tsx'),
      route('presences', 'routes/ecole/attendance.tsx'),
      route('conges', 'routes/ecole/leaves.tsx'),
      route('heures', 'routes/ecole/teaching-hours.tsx'),
      route('paie', 'routes/ecole/payroll.tsx'),
      route('paie/bulletin/:slipId', 'routes/ecole/payslip.tsx'),
      route('paie/:periodId', 'routes/ecole/payroll-period.tsx'),
      route('avances', 'routes/ecole/loans.tsx'),
      route('avances/:loanId', 'routes/ecole/loan.tsx'),
      route('rapports', 'routes/ecole/staff-reports.tsx'),
      route('mon-dossier', 'routes/mon-dossier/file.tsx', { id: 'ecole-dossier' }),
      route('mon-dossier/bulletin/:slipId', 'routes/mon-dossier/payslip.tsx', {
        id: 'ecole-bulletin',
      }),
      route('notifications', 'routes/mon-dossier/notifications.tsx', { id: 'ecole-notices' }),
      route('emplois-du-temps', 'routes/ecole/timetables.tsx'),
      route('utilisateurs/import', 'routes/ecole/import.tsx'),
      route('configuration', 'routes/ecole/config.tsx'),
      route('absences', 'routes/ecole/absences.tsx'),
      route('resultats', 'routes/ecole/results.tsx'),
      route('bulletins', 'routes/ecole/report-cards.tsx'),
      route('scolarite', 'routes/ecole/fees.tsx'),
      route('scolarite/:studentId', 'routes/ecole/fee-account.tsx'),
      route('annonces', 'routes/ecole/announcements.tsx'),
      route('messages', 'routes/ecole/messages.tsx'),
      route('vie-scolaire', 'routes/ecole/referent.tsx'),
      route('vie-scolaire/:caseId', 'routes/ecole/case.tsx'),
      route('identite', 'routes/ecole/branding.tsx'),
      route('codes', 'routes/shared/activation-codes.tsx', { id: 'ecole-codes' }),
      route('acces', 'routes/ecole/access.tsx'),
      route('reseau', 'routes/ecole/network.tsx'),
      route('abonnement', 'routes/ecole/subscription.tsx'),
      route('securite', 'routes/shared/security.tsx', { id: 'ecole-security' }),
    ]),
    route('bulletins.pdf', 'routes/ecole/payslips-pdf.ts'),
    route('recu/:paymentId', 'routes/ecole/fee-receipt.ts'),
    route('bulletins-scolaires.pdf', 'routes/ecole/report-cards-pdf.ts'),
    route('exemple.pdf', 'routes/ecole/branding-sample.ts'),
    route('personnel.csv', 'routes/ecole/staff-export.ts'),
    route('rapport/:kind/:format', 'routes/ecole/staff-report-file.ts'),
  ]),

  // Agent
  ...prefix('agent', [
    layout('routes/agent/layout.tsx', [
      index('routes/agent/dashboard.tsx'),
      route('comptes-rendus', 'routes/agent/reports.tsx'),
      route('ecole', 'routes/agent/school.tsx'),
      route('alertes', 'routes/agent/alerts.tsx'),
      route('securite', 'routes/shared/security.tsx', { id: 'agent-security' }),
    ]),
  ]),

  // Partenaire institutionnel (lecture seule, données agrégées)
  ...prefix('partenaire', [
    layout('routes/partenaire/layout.tsx', [
      index('routes/partenaire/dashboard.tsx'),
      route('regions', 'routes/partenaire/regions.tsx'),
      route('signalements', 'routes/partenaire/reports.tsx'),
      route('exports', 'routes/partenaire/exports.tsx'),
      route('securite', 'routes/shared/security.tsx', { id: 'partenaire-security' }),
    ]),
    route('export.csv', 'routes/partenaire/export-csv.ts'),
  ]),

  // Administrateur plateforme
  ...prefix('admin', [
    layout('routes/admin/layout.tsx', [
      index('routes/admin/dashboard.tsx'),
      route('organisations', 'routes/admin/organizations.tsx'),
      route('abonnements', 'routes/admin/subscriptions.tsx'),
      route('abonnements/:orgId', 'routes/admin/payments.tsx'),
      route('licences', 'routes/admin/licenses.tsx'),
      route('installation', 'routes/admin/installation.tsx'),
      route('codes', 'routes/shared/activation-codes.tsx', { id: 'admin-codes' }),
      route('utilisateurs', 'routes/admin/users.tsx'),
      route('incidents', 'routes/admin/incidents.tsx'),
      route('securite', 'routes/shared/security.tsx', { id: 'admin-security' }),
    ]),
    route('licence/:id', 'routes/admin/license-file.ts'),
  ]),
] satisfies RouteConfig;
