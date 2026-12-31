"use client";
import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useSidebar } from "../context/SidebarContext";
import { getUserRole } from '@/utils/userContext';
import {
  AccountingIcon,
  AdvancesIcon,
  ApprovalsIcon,
  AssetsIcon,
  AuditTrailIcon,
  CalenderIcon,
  ChevronDownIcon,
  CommunicationIcon,
  GridIcon,
  HorizontaLDots,
  LedgerIcon,
  LeaveIcon,
  LoansIcon,
  PayrollIcon,
  PoliciesIcon,
  ReportsIcon,
  SettingsIcon,
  TicketIcon,
  UserCircleIcon,
} from "../icons/index";
import SidebarWidget from "./SidebarWidget";

type NavItem = {
  name: string;
  icon: React.ReactNode;
  path?: string;
  disabled?: boolean;
  subItems?: { name: string; path: string; pro?: boolean; new?: boolean }[];
};

// LMS Module Icons
const KPIIconComponent = () => (
  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
  </svg>
);

const ReviewIconComponent = () => (
  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 002-2V2 0 7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
  </svg>
);

const WorkflowIconComponent = () => (
  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
  </svg>
);

const AssistantIconComponent = () => (
  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
  </svg>
);

const RoleCardIconComponent = () => (
  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
  </svg>
);

const REMUNERATION_ALLOWED_USER_IDS = [963, 938, 9, 1921, 2706, 2, 3];
const APPROVED_STATEMENTS_ALLOWED_USER_IDS = [963, 938, 9, 1921, 2706, 2, 3];

const navItems: NavItem[] = [
  {
    icon: <GridIcon />,
    name: "Headlines",
    path: "/",
  },
  // {
  //   icon: <AssistantIconComponent />,
  //   name: "Assistant",
  //   path: "/lms/assistant",
  //   disabled: true,
  // },
  // {
  //   icon: <KPIIconComponent />,
  //   name: "My KPI Scores",
  //   path: "/lms/kpi-dashboard",
  //   disabled: true,
  // },
  // {
  //   icon: <ReviewIconComponent />,
  //   name: "Reviews",
  //   path: "/lms/reviews",
  //   disabled: true,
  // },
  // {
  //   icon: <WorkflowIconComponent />,
  //   name: "Workflows",
  //   path: "/lms/workflows",
  //   disabled: true,
  // },
  // {
  //   icon: <CalenderIcon />,
  //   name: "Calendar",
  //   path: "/calendar",
  //   disabled: true,
  // },
  // {
  //   icon: <RoleCardIconComponent />,
  //   name: "Role Card",
  //   path: "/lms/role-cards",
  //   disabled: true,
  // },
  {
    name: "Remuneration",
    icon: <PayrollIcon />,
    subItems: [
      // { name: "Dashboard", path: "/remuneration", pro: false, new: true },
      // { name: "Managers", path: "/remuneration/managers", pro: false },
      { name: "Calculator", path: "/remuneration/calculator", pro: false },
      // { name: "Approvals", path: "/remuneration/approvals", pro: false },
      { name: "Province Approvals", path: "/remuneration/provincial-approvals", pro: false, new: true },
      { name: "Approved Statements", path: "/remuneration/approved", pro: false, new: true },
      // { name: "Structure", path: "/remuneration/structure", pro: false },
      // { name: "Reports", path: "/remuneration/reports", pro: false },
    ],
  },
  {
    name: "Settings",
    icon: <SettingsIcon />,
    subItems: [
      { name: "General", path: "/settings/general", pro: false },
      { name: "Organisation", path: "/settings/organisation", pro: false },
      { name: "Impersonate Profile", path: "/settings/impersonate", pro: false, new: true },
      { name: "System fail safes", path: "/settings/fail-safes", pro: false },
      { name: "KPI Settings", path: "/lms/kpi-settings", pro: false, new: true },
    ],
  },
];

const AppSidebar: React.FC = () => {
  const { isExpanded, isMobileOpen, isHovered, setIsHovered } = useSidebar();
  const pathname = usePathname();

  const [openSubmenu, setOpenSubmenu] = useState<number | null>(null);
  const [submenuPath, setSubmenuPath] = useState<string>(pathname);
  const [navigationTarget, setNavigationTarget] = useState<string | null>(null);
  const [subMenuHeight, setSubMenuHeight] = useState<Record<string, number>>(
    {}
  );
  const subMenuRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [currentPositionId, setCurrentPositionId] = useState<number | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const stored = localStorage.getItem('thisUser');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && typeof parsed.id !== 'undefined') setCurrentUserId(Number(parsed.id));
          let pos: number | null = null;
          const rawPos = parsed?.position_id ?? parsed?.job_position ?? parsed?.jobPosition ?? parsed?.positionId;
          if (rawPos !== undefined && rawPos !== null) pos = Number(rawPos);
          // Fallback: resolve from position/role/tier strings
          if (pos === null || Number.isNaN(pos)) {
            const roleStr = String(parsed?.position || parsed?.role || parsed?.tier || parsed?.positionName || '').toLowerCase();
            if (roleStr.includes('provincial')) pos = 2;
          }
          setCurrentPositionId(pos);
        }
      } catch {
        // ignore
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const [isProvincialManager, setIsProvincialManager] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const stored = localStorage.getItem('thisUser');
        if (stored) {
          const parsed = JSON.parse(stored);
          const userId = parsed && typeof parsed.id !== 'undefined' ? Number(parsed.id) : null;
          if (userId !== null && [963, 938, 9, 1921, 2, 3].includes(userId)) {
            setIsAdminUser(true);
          }
          const jobPos = parsed?.job_position ?? parsed?.jobPosition ?? parsed?.position_id ?? parsed?.positionId;
          const roleStr = String(parsed?.position || parsed?.role || parsed?.tier || parsed?.positionName || '').toLowerCase();
          if (Number(jobPos) === 2 || roleStr.includes('provincial')) {
            setIsProvincialManager(true);
          }
        }
      } catch {
        // ignore
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const visibleNavItems = (!isAdminUser && !isProvincialManager)
    ? navItems.filter((nav) => nav.name !== 'Remuneration')
    : isProvincialManager && !isAdminUser
    ? navItems.map((nav) => {
        if (nav.name !== 'Remuneration') return nav;
        return { ...nav, subItems: [{ name: 'Province Approvals', path: '/remuneration/provincial-approvals', pro: false, new: true }] };
      })
    : navItems;

  const isActive = useCallback((path: string) => path === pathname, [pathname]);

  const openSubmenuIndex = submenuPath === pathname ? openSubmenu : null;

  const handleNavigationClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const targetPath = new URL(href, window.location.href).pathname;
    setSubmenuPath(targetPath);
    setOpenSubmenu(null);
    setNavigationTarget(targetPath === pathname ? null : targetPath);
  };

  useEffect(() => {
    // Set the height of the submenu items when the submenu is opened
    if (openSubmenuIndex !== null) {
      const key = `${openSubmenuIndex}`;
      if (subMenuRefs.current[key]) {
        setSubMenuHeight((prevHeights) => ({
          ...prevHeights,
          [key]: subMenuRefs.current[key]?.scrollHeight || 0,
        }));
      }
    }
  }, [openSubmenuIndex]);

  const handleSubmenuToggle = (index: number) => {
    setSubmenuPath(pathname);
    setOpenSubmenu(openSubmenuIndex === index ? null : index);
  };

  const renderMenuItems = (navItems: NavItem[]) => (
    <ul className="flex flex-col gap-4">
      {navItems.map((nav, index) => (
        <li key={nav.name}>
          {nav.subItems ? (
            <button
              onClick={() => handleSubmenuToggle(index)}
              className={`menu-item group  ${
                openSubmenuIndex === index
                  ? "menu-item-active"
                  : "menu-item-inactive"
              } cursor-pointer ${
                !isExpanded && !isHovered
                  ? "lg:justify-center"
                  : "lg:justify-start"
              }`}
            >
              <span
                className={` ${
                  openSubmenuIndex === index
                    ? "menu-item-icon-active"
                    : "menu-item-icon-inactive"
                }`}
              >
                {nav.icon}
              </span>
              {(isExpanded || isHovered || isMobileOpen) && (
                <span className={`menu-item-text`}>{nav.name}</span>
              )}
              {(isExpanded || isHovered || isMobileOpen) && (
                <ChevronDownIcon
                  className={`ml-auto w-5 h-5 transition-transform duration-200  ${
                    openSubmenuIndex === index
                      ? "rotate-180 text-brand-500"
                      : ""
                  }`}
                />
              )}
            </button>
          ) : (
            nav.path && (
              nav.disabled ? (
                <div
                  className={`menu-item group menu-item-inactive opacity-50 cursor-not-allowed`}
                >
                  <span className="menu-item-icon-inactive">
                    {nav.icon}
                  </span>
                  {(isExpanded || isHovered || isMobileOpen) && (
                    <span className={`menu-item-text`}>{nav.name}</span>
                  )}
                </div>
              ) : (
                <Link
                  href={nav.path}
                  onClick={(event) => handleNavigationClick(event, nav.path!)}
                  className={`menu-item group ${
                    isActive(nav.path) ? "menu-item-active" : "menu-item-inactive"
                  }`}
                >
                  <span
                    className={`${
                      isActive(nav.path)
                        ? "menu-item-icon-active"
                        : "menu-item-icon-inactive"
                    }`}
                  >
                    {nav.icon}
                  </span>
                  {(isExpanded || isHovered || isMobileOpen) && (
                    <span className={`menu-item-text`}>{nav.name}</span>
                  )}
                </Link>
              )
            )
          )}
          {nav.subItems && (isExpanded || isHovered || isMobileOpen) && (
            <div
              ref={(el) => {
                subMenuRefs.current[`${index}`] = el;
              }}
              className="overflow-hidden transition-all duration-300"
              style={{
                height:
                  openSubmenuIndex === index
                    ? `${subMenuHeight[`${index}`]}px`
                    : "0px",
              }}
            >
              <ul className="mt-2 space-y-1 ml-9">
                {nav.subItems.map((subItem) => (
                  <li key={subItem.name}>
                    <Link
                      href={subItem.path}
                      onClick={(event) => handleNavigationClick(event, subItem.path)}
                      className={`menu-dropdown-item ${
                        isActive(subItem.path)
                          ? "menu-dropdown-item-active"
                          : "menu-dropdown-item-inactive"
                      }`}
                    >
                      {subItem.name}
                      <span className="flex items-center gap-1 ml-auto">
                        {subItem.new && (
                          <span
                            className={`ml-auto ${
                              isActive(subItem.path)
                                ? "menu-dropdown-badge-active"
                                : "menu-dropdown-badge-inactive"
                            } menu-dropdown-badge `}
                          >
                            new
                          </span>
                        )}
                        {subItem.pro && (
                          <span
                            className={`ml-auto ${
                              isActive(subItem.path)
                                ? "menu-dropdown-badge-active"
                                : "menu-dropdown-badge-inactive"
                            } menu-dropdown-badge `}
                          >
                            pro
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </li>
      ))}
    </ul>
  );

  return (
    <>
    <aside
      className={`fixed mt-16 lg:mt-0 top-0 left-0 z-50 h-screen px-5 flex flex-col overflow-hidden border-r border-cyan-200/60 text-gray-900 transition-all duration-300 ease-in-out dark:border-cyan-800/40 dark:text-white
        bg-gradient-to-b from-cyan-50 via-sky-100/90 to-teal-50
        dark:from-slate-950 dark:via-cyan-950/80 dark:to-sky-950/70
        ${
          isExpanded || isMobileOpen
            ? "w-[290px]"
            : isHovered
            ? "w-[290px]"
            : "w-[90px]"
        }
        ${isMobileOpen ? "translate-x-0" : "-translate-x-full"}
        lg:translate-x-0`}
      onMouseEnter={() => !isExpanded && setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-24 -left-16 h-64 w-64 rounded-full bg-cyan-300/40 blur-3xl dark:bg-cyan-500/20" />
        <div className="absolute top-1/3 -right-20 h-72 w-72 rounded-full bg-sky-300/35 blur-3xl dark:bg-sky-500/15" />
        <div className="absolute bottom-0 left-0 h-56 w-56 rounded-full bg-teal-200/40 blur-3xl dark:bg-teal-500/15" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.55),transparent_35%),radial-gradient(circle_at_80%_10%,rgba(186,230,253,0.45),transparent_30%),radial-gradient(circle_at_50%_80%,rgba(153,246,228,0.35),transparent_35%)] dark:bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.12),transparent_35%),radial-gradient(circle_at_80%_10%,rgba(56,189,248,0.10),transparent_30%),radial-gradient(circle_at_50%_80%,rgba(45,212,191,0.10),transparent_35%)]" />
        <div
          className="absolute inset-0 opacity-20 mix-blend-soft-light dark:opacity-15"
          style={{
            backgroundImage:
              "radial-gradient(rgba(14,165,233,0.35) 0.8px, transparent 0.8px), radial-gradient(rgba(20,184,166,0.25) 0.8px, transparent 0.8px)",
            backgroundSize: "22px 22px, 34px 34px",
            backgroundPosition: "0 0, 12px 10px",
          }}
        />
      </div>

      <div className="relative z-10 flex h-full flex-col">
        <div
          className={`py-8 flex items-center gap-3 ${
            !isExpanded && !isHovered ? "lg:justify-center" : "justify-start"
          }`}
        >
          <Link
            href="/"
            onClick={(event) => handleNavigationClick(event, "/")}
            className="flex items-center gap-3"
          >
            <Image
              src="/images/logo/logo.jpg"
              alt="Logo"
              width={isExpanded || isHovered || isMobileOpen ? 40 : 40}
              height={isExpanded || isHovered || isMobileOpen ? 40 : 40}
              className="object-contain"
            />
            {(isExpanded || isHovered || isMobileOpen) && (
              <span className="text-xl font-semibold text-gray-900 dark:text-white">
                Whence
              </span>
            )}
          </Link>
        </div>
        <div className="flex flex-col overflow-y-auto duration-300 ease-linear no-scrollbar">
          <nav className="mb-6">
            <div className="flex flex-col gap-4">
              <div>
                <h2
                  className={`mb-4 text-xs uppercase flex leading-[20px] text-gray-500 dark:text-cyan-200/70 ${
                    !isExpanded && !isHovered
                      ? "lg:justify-center"
                      : "justify-start"
                  }`}
                >
                  {isExpanded || isHovered || isMobileOpen ? (
                    "Menu"
                  ) : (
                    <HorizontaLDots />
                  )}
                </h2>
                {renderMenuItems(visibleNavItems)}
              </div>
            </div>
          </nav>
          {isExpanded || isHovered || isMobileOpen ? <SidebarWidget /> : null}
        </div>
      </div>
    </aside>
    {navigationTarget !== null && navigationTarget !== pathname && (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading page"
        className="fixed inset-0 z-[1000000] flex items-center justify-center bg-white/90 backdrop-blur-sm dark:bg-gray-950/90"
      >
        <div className="flex flex-col items-center gap-4">
          <div className="h-14 w-14 animate-spin rounded-full border-4 border-gray-200 border-t-brand-500 dark:border-gray-700 dark:border-t-brand-400" />
          <span className="text-sm font-medium text-gray-600 dark:text-gray-300">Loading page…</span>
        </div>
      </div>
    )}
    </>
  );
};

export default AppSidebar;
