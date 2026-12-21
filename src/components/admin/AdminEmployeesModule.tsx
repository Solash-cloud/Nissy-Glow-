import React, {useEffect, useState} from 'react';
import {Edit3, Plus, ShieldCheck, Trash2, UserCheck, X} from 'lucide-react';
import type {
  AdminPermissions,
  AdminSummaryAccount,
  EmployeeAccount,
  EmployeeJobRole,
  UserProfile,
} from '../../types';
import {
  EMPTY_PERMISSIONS,
  JOB_ROLE_DEFAULT_PERMISSIONS,
} from '../../initialCatalog';
import {
  fetchAdminSecurityAccounts,
  saveAdminSecurityAccount,
} from '../../lib/storeService';
import {
  deleteEmployee,
  fetchEmployees,
  saveEmployee,
  toggleEmployeeActive,
} from '../../lib/erpService';

interface AdminEmployeesModuleProps {
  user: UserProfile;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

const PERMISSION_ITEMS: {key: keyof AdminPermissions; label: string}[] = [
  {key: 'canUsePOS', label: 'Punto de Venta (POS)'},
  {key: 'canManageCashRegister', label: 'Control de Caja Registradora'},
  {key: 'canManageProducts', label: 'Productos y Categorías'},
  {key: 'canManageInventory', label: 'Inventario Unificado'},
  {key: 'canManageOrders', label: 'Pedidos Online y Pagos'},
  {key: 'canManageInvoices', label: 'Facturación e Impresión'},
  {key: 'canManageCustomers', label: 'Clientes y Consultas'},
  {key: 'canManageSuppliers', label: 'Proveedores'},
  {key: 'canManageFinances', label: 'Finanzas, Ingresos y Gastos'},
  {key: 'canManageDebts', label: 'Deudas y Abonos'},
  {key: 'canViewReports', label: 'Reportes y Estadísticas'},
  {key: 'canManageSettings', label: 'Configuración y Promociones'},
  {key: 'canManageEmployees', label: 'Gestión de Empleados'},
];

const JOB_ROLE_LABELS: Record<EmployeeJobRole, string> = {
  cajero: 'Cajero(a)',
  vendedor: 'Vendedor(a)',
  inventario: 'Encargado de Inventario',
  contador: 'Contador / Finanzas',
  gerente: 'Gerente de Tienda',
};

export const AdminEmployeesModule: React.FC<AdminEmployeesModuleProps> = ({
  user,
  onNotice,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<EmployeeAccount[]>([]);
  const [adminAccounts, setAdminAccounts] = useState<AdminSummaryAccount[]>([]);

  // Employee Editor Modal/Form
  const [editing, setEditing] = useState<{
    id?: string;
    name: string;
    email: string;
    phone: string;
    jobRole: EmployeeJobRole;
    permissions: AdminPermissions;
    active: boolean;
    notes: string;
  } | null>(null);
  const [savingEmp, setSavingEmp] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [empList, secList] = await Promise.all([
        fetchEmployees(),
        user.role === 'super_admin'
          ? fetchAdminSecurityAccounts().catch(() => [] as AdminSummaryAccount[])
          : Promise.resolve([] as AdminSummaryAccount[]),
      ]);
      setEmployees(empList);
      setAdminAccounts(secList);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al cargar equipo y permisos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [user.role]);

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEmp(true);
    try {
      await saveEmployee(editing);
      setEditing(null);
      await loadData();
      onNotice('Colaborador y permisos guardados correctamente.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo guardar el colaborador.');
    } finally {
      setSavingEmp(false);
    }
  };

  const handleSaveAdminAccount = async (acc: AdminSummaryAccount) => {
    try {
      await saveAdminSecurityAccount(acc);
      onNotice(`Cuenta "${acc.name}" actualizada.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al actualizar cuenta administrativa.');
    }
  };

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando empleados y permisos...</p>;
  }

  return (
    <div className="space-y-6">
      {/* Employees Section */}
      <div className="rounded-xl border border-[#EFE3E6] bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
              Empleados, Cajeros y Permisos ({employees.length})
            </h2>
            <p className="text-xs text-[#6E5A61]">
              Los colaboradores autorizados inician sesión con su cuenta de Google y solo acceden a los módulos asignados.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setEditing({
                name: '',
                email: '',
                phone: '',
                jobRole: 'cajero',
                permissions: {...JOB_ROLE_DEFAULT_PERMISSIONS.cajero},
                active: true,
                notes: '',
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Agregar empleado / cajero</span>
          </button>
        </div>

        {editing && (
          <form
            onSubmit={handleSaveEmployee}
            className="rounded-xl border border-[#D4AF7A] bg-[#FDF9FA] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#EFE3E6] pb-2.5">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                {editing.id ? `Editar colaborador: ${editing.name}` : 'Nuevo colaborador'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-[#57464C] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-medium text-[#57464C] mb-1">Nombre completo *</label>
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({...editing, name: e.target.value})}
                  className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-[#57464C] mb-1">Correo Google *</label>
                <input
                  required
                  type="email"
                  disabled={Boolean(editing.id)}
                  value={editing.email}
                  onChange={(e) => setEditing({...editing, email: e.target.value})}
                  placeholder="cajero@gmail.com"
                  className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 disabled:bg-[#F5EEF0]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#57464C] mb-1">Teléfono</label>
                <input
                  value={editing.phone}
                  onChange={(e) => setEditing({...editing, phone: e.target.value})}
                  className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-[#57464C] mb-1">Puesto / Plantilla</label>
                <select
                  value={editing.jobRole}
                  onChange={(e) => {
                    const role = e.target.value as EmployeeJobRole;
                    setEditing({
                      ...editing,
                      jobRole: role,
                      permissions: {...JOB_ROLE_DEFAULT_PERMISSIONS[role]},
                    });
                  }}
                  className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
                >
                  {Object.entries(JOB_ROLE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 border-t border-[#EFE3E6] pt-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#2D2226]">Permisos granulares por módulo</span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.active}
                    onChange={(e) => setEditing({...editing, active: e.target.checked})}
                  />
                  <span>Cuenta activa</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {PERMISSION_ITEMS.map((item) => (
                  <label
                    key={item.key}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#EFE3E6] bg-white px-3 py-2 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(editing.permissions[item.key])}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          permissions: {
                            ...editing.permissions,
                            [item.key]: e.target.checked,
                          },
                        })
                      }
                    />
                    <span className="text-[#2D2226]">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#57464C] mb-1">Notas (turno, sucursal)</label>
              <input
                value={editing.notes}
                onChange={(e) => setEditing({...editing, notes: e.target.value})}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[#E2D4D8] bg-white px-4 py-2 font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEmp}
                className="rounded-lg bg-[#B85A74] px-5 py-2 font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
              >
                {savingEmp ? 'Guardando...' : 'Guardar empleado'}
              </button>
            </div>
          </form>
        )}

        {employees.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E2D4D8] bg-[#FDF9FA] p-6 text-center text-xs text-[#6E5A61] space-y-1.5">
            <UserCheck className="w-6 h-6 text-[#B85A74] mx-auto" />
            <p>
              Aún no hay empleados registrados. Cuando contrates cajeros o vendedores para la tienda física, agrégalos aquí con su correo de Google.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#EFE3E6] text-[#6E5A61]">
                <tr>
                  <th className="py-2.5 pr-3 font-semibold">Colaborador</th>
                  <th className="py-2.5 pr-3 font-semibold">Puesto</th>
                  <th className="py-2.5 pr-3 font-semibold">Permisos activos</th>
                  <th className="py-2.5 pr-3 font-semibold">Estado</th>
                  <th className="py-2.5 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3E7EA]">
                {employees.map((emp) => {
                  const activePermCount = PERMISSION_ITEMS.filter((p) => emp.permissions[p.key]).length;
                  return (
                    <tr key={emp.id}>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-[#2D2226]">{emp.name}</div>
                        <div className="text-[11px] text-[#6E5A61]">{emp.email}</div>
                      </td>
                      <td className="py-3 pr-3 text-[#57464C]">
                        {JOB_ROLE_LABELS[emp.jobRole] || emp.jobRole}
                      </td>
                      <td className="py-3 pr-3 font-mono text-[#57464C]">
                        {activePermCount} de {PERMISSION_ITEMS.length} módulos
                      </td>
                      <td className="py-3 pr-3">
                        <button
                          type="button"
                          onClick={async () => {
                            await toggleEmployeeActive(emp.id, emp.active);
                            await loadData();
                            onNotice(
                              emp.active
                                ? `Acceso desactivado para ${emp.name}.`
                                : `Acceso reactivado para ${emp.name}.`
                            );
                          }}
                          className={`rounded-lg px-2.5 py-1 font-medium cursor-pointer ${
                            emp.active
                              ? 'bg-[#EEF7F2] text-[#266B48]'
                              : 'bg-[#FDF0F0] text-[#993333]'
                          }`}
                        >
                          {emp.active ? 'Activo' : 'Suspendido'}
                        </button>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setEditing({
                                id: emp.id,
                                name: emp.name,
                                email: emp.email,
                                phone: emp.phone,
                                jobRole: emp.jobRole,
                                permissions: {...EMPTY_PERMISSIONS, ...emp.permissions},
                                active: emp.active,
                                notes: emp.notes,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2D4D8] px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Permisos</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteEmployee(emp.id);
                              await loadData();
                              onNotice('Colaborador eliminado.');
                            }}
                            className="p-1.5 rounded-lg border border-[#F2CACA] text-[#993333] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Super Admin Backup Account Matrix */}
      {user.role === 'super_admin' && adminAccounts.length > 0 && (
        <div className="rounded-xl border border-[#D4AF7A]/70 bg-[#FFFDFD] p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#B85A74]" />
            <div>
              <h3 className="font-editorial text-2xl font-semibold text-[#2D2226]">
                Administradora Principal y Cuenta de Respaldo
              </h3>
              <p className="text-xs text-[#6E5A61]">
                Configuración de permisos administrativos de la cuenta de respaldo.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {adminAccounts.map((acc) => (
              <div key={acc.id} className="rounded-xl border border-[#EFE3E6] bg-white p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold uppercase tracking-wider text-[#B85A74]">
                    {acc.role === 'super_admin' ? 'Administradora Principal' : 'Administradora de Respaldo'}
                  </span>
                  {acc.role === 'backup_admin' && (
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acc.active}
                        onChange={(e) =>
                          setAdminAccounts(
                            adminAccounts.map((a) =>
                              a.id === acc.id ? {...a, active: e.target.checked} : a
                            )
                          )
                        }
                      />
                      Activa
                    </label>
                  )}
                </div>

                <input
                  value={acc.name}
                  onChange={(e) =>
                    setAdminAccounts(
                      adminAccounts.map((a) => (a.id === acc.id ? {...a, name: e.target.value} : a))
                    )
                  }
                  className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2"
                />
                <input
                  readOnly
                  type="email"
                  value={acc.email}
                  className="w-full rounded-lg border border-[#E2D4D8] bg-[#FAF6F7] px-3 py-2 text-[#6E5A61]"
                />

                {acc.role === 'backup_admin' && (
                  <div className="pt-2 border-t border-[#F3E7EA] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {PERMISSION_ITEMS.map((pl) => (
                      <label key={pl.key} className="inline-flex items-center gap-1.5 text-[11px] text-[#57464C]">
                        <input
                          type="checkbox"
                          checked={Boolean(acc.permissions[pl.key])}
                          onChange={(e) =>
                            setAdminAccounts(
                              adminAccounts.map((a) =>
                                a.id === acc.id
                                  ? {
                                      ...a,
                                      permissions: {
                                        ...a.permissions,
                                        [pl.key]: e.target.checked,
                                      },
                                    }
                                  : a
                              )
                            )
                          }
                        />
                        {pl.label}
                      </label>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleSaveAdminAccount(acc)}
                  className="w-full rounded-lg bg-[#2D2226] py-2 text-xs font-semibold text-white hover:bg-[#443439] cursor-pointer"
                >
                  Guardar cambios de cuenta
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
