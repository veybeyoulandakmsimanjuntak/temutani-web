import { useEffect, useMemo, useState } from "react";
import { supabase, uploadMediaFile } from "./lib/supabase";
import { SplitWordTitle, AnimatedCard } from "./animations";

type Role = "vendor" | "farmer" | "owner";
type PublicRole = "vendor" | "farmer";
type ProTargetRole = "vendor" | "farmer";
type Modal =
  | "guide"
  | "account"
  | "login"
  | "googleAuth"
  | "forgotPassword"
  | "changePassword"
  | "deleteAccount"
  | "profile"
  | "pro"
  | "proPayment"
  | "productDetail"
  | "rfq"
  | "checkout"
  | "payment"
  | "success"
  | "review"
  | "seller"
  | "feedback"
  | null;
type Nav = "beranda" | "disukai" | "detail" | "notifikasi" | "pengantaran" | "profil";
type FarmerTab = "orders" | "upload" | "inventory";
type InfoPageKey = "about" | "contact" | "privacy" | "terms" | "payment";

const lakeToba = "/assets/toba-samosir-4k.jpg";
const farmerPhoto =
  "https://images.unsplash.com/photo-1700906310080-65a7d9718929?auto=format&fit=crop&w=900&q=80";

const ADMIN_WHATSAPP_NUMBER = "6282117097261";
const ADMIN_EWALLET_NUMBER = "082117097261";
const STORAGE_KEY = "temutani_session_v1";

const fallbackImageByCommodity: Record<string, string> = {
  "Beras Toba":
    "https://images.unsplash.com/photo-1530507629858-e4977d30e9e0?auto=format&fit=crop&w=900&q=80",
  "Jagung Pipil":
    "https://images.unsplash.com/photo-1741354125181-d2ad1fc15d35?auto=format&fit=crop&w=900&q=80",
  "Cabai Merah Keriting":
    "https://images.unsplash.com/photo-1776722202874-23da0f9531d9?auto=format&fit=crop&w=900&q=80",
  "Kopi Arabika Toba":
    "https://images.unsplash.com/photo-1447933601403-0c6688de566e?auto=format&fit=crop&w=900&q=80",
  Andaliman:
    "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=900&q=80",
};

const commodityInfo = {
  "Beras Toba": {
    price: 14800,
    middlemanPrice: 12200,
    specs: ["Kadar air maks. 14%", "Kemasan 5–50 kg"],
  },
  "Jagung Pipil": {
    price: 7200,
    middlemanPrice: 5600,
    specs: ["Kadar air 14–15%", "Bulir padat"],
  },
  "Cabai Merah Keriting": {
    price: 38500,
    middlemanPrice: 29000,
    specs: ["Segar petik", "Prioritas masa simpan"],
  },
  "Kopi Arabika Toba": {
    price: 98500,
    middlemanPrice: 81000,
    specs: ["Kadar air 11–12%", "Tersortasi"],
  },
  Andaliman: {
    price: 72000,
    middlemanPrice: 55000,
    specs: ["Segar hijau", "Aroma khas"],
  },
};

const districtLocations = [
  "Laguboti, Toba",
  "Balige, Toba",
  "Porsea, Toba",
  "Lumban Julu, Toba",
  "Pangururan, Samosir",
  "Simanindo, Samosir",
  "Onan Runggu, Samosir",
];

type Product = {
  id: number;
  name: string;
  variant: string;
  farmer: string;
  location: string;
  rating: number;
  stock: number;
  price: number;
  specs: string[];
  image: string;
  promoted: boolean;
  fresh: boolean;
  verified: boolean;
  harvestDate?: string;
  weeklyCapacity?: number;
  notes?: string;
};

type AccountProfile = {
  name: string;
  role: "Vendor" | "Petani";
  location: string;
  rating: number;
  chatPerformance: string;
  products: number;
  joined: string;
  description: string;
  nib: string;
  storeLink: string;
  phone: string;
  verified: boolean;
  mainCommodities?: string[];
};

type FarmerVerificationData = {
  nik: string;
  farmGroupName: string;
  farmLocation: string;
  landAreaHa: string;
  primaryCommodity: string;
  verifiedAt: string;
};

type OrderItem = {
  id: string;
  item: string;
  farmer: string;
  status: string;
  step: number;
  value: string;
  qcPhoto?: string;
  date: string;
};

type RfqItem = {
  id: string;
  buyer: string;
  productName: string;
  variant: string;
  qty: number;
  offeredPrice: number;
  originalPrice: number;
  schedule: string;
  status: "Menunggu Respons" | "Diterima" | "Ditolak";
};

const featuredAccounts: AccountProfile[] = [];
const initialProducts: Product[] = [];
const initialOrders: OrderItem[] = [];
const initialRfqs: RfqItem[] = [];

function sellerFromProduct(product: Product): AccountProfile {
  const known = featuredAccounts.find((account) => account.name === product.farmer);
  if (known) return known;
  return {
    name: product.farmer,
    role: "Petani",
    location: product.location,
    rating: product.rating,
    chatPerformance: "95% dibalas ≤ 15 menit",
    products: 1,
    joined: "Mitra Terverifikasi",
    description: `Pemasok ${product.name} lokal dengan stok dan kualitas panen yang diperbarui secara berkala.`,
    nib: `12${String(product.id).slice(-10).padStart(11, "0")}`,
    storeLink: `temutani.id/toko/${product.farmer.toLowerCase().replaceAll(" ", "-")}`,
    phone: ADMIN_WHATSAPP_NUMBER,
    verified: product.verified,
    mainCommodities: [product.name],
  };
}

const fmt = (n: number) => new Intl.NumberFormat("id-ID").format(n);
const rupiah = (n: number) => `Rp ${fmt(n)}`;

function MobileResponsiveStyles() {
  return (
    <style>{`
      html, body {
        max-width: 100%;
        overflow-x: hidden;
        -webkit-text-size-adjust: 100%;
      }

      .offline-banner {
        background: #b91c1c;
        color: #fff;
        text-align: center;
        padding: 8px 14px;
        font-size: 12.5px;
        font-weight: 600;
        position: sticky;
        top: 0;
        z-index: 9999;
      }

      .auth-about-box {
        margin-top: 14px;
        padding: 12px 14px;
        border-radius: 12px;
        background: rgba(66, 46, 28, 0.06);
        border: 1px solid rgba(66, 46, 28, 0.14);
        text-align: left;
      }

      .auth-about-box strong {
        display: block;
        font-size: 13px;
        color: #2f5233;
        margin-bottom: 4px;
      }

      .auth-about-box p {
        margin: 0;
        font-size: 12.5px;
        line-height: 1.5;
        color: #4a3b2c;
      }

      .farmer-req-box {
        background: #f5f9f4;
        border: 1px solid #cce0ca;
        border-radius: 12px;
        padding: 12px 14px;
        margin: 10px 0 14px;
        text-align: left;
      }

      .farmer-req-box h4 {
        margin: 0 0 6px;
        font-size: 13px;
        color: #254728;
      }

      .farmer-req-box ul {
        margin: 0;
        padding-left: 18px;
        font-size: 12px;
        color: #3d523e;
        line-height: 1.55;
      }

      .privacy-notice-pill {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 11px 13px;
        border-radius: 10px;
        background: #f3f7f2;
        border: 1px solid #d5e3d2;
        color: #2c4a2e;
        font-size: 12.5px;
        line-height: 1.45;
        margin-bottom: 14px;
      }

      .heart.loved {
        background: #fee2e2 !important;
        color: #dc2626 !important;
        border-color: #fca5a5 !important;
        transform: scale(1.08);
        font-weight: 800;
      }

      .harvest-photo-picker {
        border: 1.5px dashed #8fa88e;
        background: #f7faf6;
        border-radius: 14px;
        padding: 14px;
        margin-bottom: 14px;
        display: flex;
        align-items: center;
        gap: 14px;
        flex-wrap: wrap;
      }

      .harvest-photo-preview {
        width: 104px;
        height: 104px;
        border-radius: 12px;
        object-fit: cover;
        border: 1px solid #cbd5e1;
        background: #e2e8f0;
        flex-shrink: 0;
      }

      .harvest-photo-placeholder {
        width: 104px;
        height: 104px;
        border-radius: 12px;
        background: #eaf1e9;
        border: 1px solid #cde0cb;
        color: #2d5233;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        font-size: 11px;
        font-weight: 700;
        text-align: center;
        padding: 6px;
        flex-shrink: 0;
      }

      .ewallet-transfer-card {
        background: linear-gradient(135deg, #f3faf2 0%, #fef9ec 100%);
        border: 1.5px solid #2d5233;
        border-radius: 14px;
        padding: 16px;
        margin: 14px 0;
      }

      .ewallet-number-box {
        display: flex;
        align-items: center;
        justify-content: space-between;
        background: #fff;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        padding: 10px 14px;
        margin: 10px 0;
        gap: 10px;
      }

      .ewallet-number-box strong {
        font-size: 18px;
        letter-spacing: 0.5px;
        color: #1f5124;
        font-family: monospace;
      }

      .copy-pill-btn {
        background: #2d5233;
        color: #fff;
        border: none;
        border-radius: 8px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }

      .copy-pill-btn.copied {
        background: #15803d;
      }

      .pro-role-switcher {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        background: #f1f5f0;
        padding: 5px;
        border-radius: 12px;
        margin-bottom: 14px;
      }

      .pro-role-switcher button {
        border: none;
        background: transparent;
        padding: 10px 12px;
        border-radius: 9px;
        font-weight: 700;
        font-size: 13px;
        color: #4a554a;
        cursor: pointer;
        transition: all 0.2s;
      }

      .pro-role-switcher button.active {
        background: #2d5233;
        color: #fff;
        box-shadow: 0 2px 8px rgba(45, 82, 51, 0.2);
      }

      .store-commodity-group {
        background: #fff;
        border: 1px solid #e4e8e3;
        border-radius: 14px;
        padding: 16px;
        margin-bottom: 16px;
      }

      .store-commodity-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 12px;
        padding-bottom: 10px;
        border-bottom: 1px solid #eef1ed;
      }

      .store-commodity-list {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
        gap: 12px;
      }

      .store-mini-card {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px;
        border-radius: 12px;
        background: #fafbf9;
        border: 1px solid #e2e8e0;
        text-align: left;
        cursor: pointer;
        transition: all 0.2s ease;
        width: 100%;
      }

      .store-mini-card:hover {
        border-color: #2d5233;
        background: #f2f8f1;
      }

      .seller-products-section {
        margin-top: 18px;
        padding-top: 16px;
        border-top: 1px solid #e5e9e4;
      }

      .seller-product-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
        gap: 12px;
        margin-top: 12px;
      }

      .seller-product-item {
        border: 1px solid #e2e7e1;
        border-radius: 12px;
        overflow: hidden;
        background: #fff;
        display: flex;
        flex-direction: column;
      }

      .seller-product-item img {
        width: 100%;
        height: 110px;
        object-fit: cover;
      }

      .seller-product-item-body {
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        flex: 1;
      }

      .price-compare-card {
        background: #f6faf5;
        border: 1px solid #cfe3cc;
        border-radius: 12px;
        padding: 14px;
        margin: 14px 0;
      }

      .price-compare-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin-top: 8px;
      }

      .price-compare-item {
        padding: 10px;
        border-radius: 8px;
        background: #fff;
        border: 1px solid #e4ece3;
      }

      .price-compare-item.highlight {
        background: #eaf5e8;
        border-color: #659b5e;
      }

      .floating-feedback-btn {
        position: fixed;
        right: 16px;
        bottom: 84px;
        z-index: 80;
        background: #422E1C;
        color: #fff;
        border: none;
        border-radius: 999px;
        padding: 10px 16px;
        font-size: 12.5px;
        font-weight: 700;
        display: flex;
        align-items: center;
        gap: 6px;
        box-shadow: 0 6px 18px rgba(0,0,0,0.22);
        cursor: pointer;
      }

      .qc-upload-box {
        margin-top: 10px;
        padding: 10px 12px;
        border-radius: 10px;
        background: #f8f9f8;
        border: 1px dashed #b9c7b8;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }

      .qc-thumb {
        width: 54px;
        height: 54px;
        border-radius: 8px;
        object-fit: cover;
        border: 1px solid #d4dfd3;
      }

      .empty-state-card {
        background: #fff;
        border: 1px dashed #cbd5e1;
        border-radius: 16px;
        padding: 36px 20px;
        text-align: center;
        color: #475569;
      }

      @media (max-width: 768px) {
        .auth-page {
          grid-template-columns: 1fr !important;
          min-height: 100dvh;
        }

        .auth-visual {
          display: none !important;
        }

        .auth-mobile-logo {
          display: flex !important;
          justify-content: center;
          margin-bottom: 12px;
        }

        .auth-form-side {
          padding: 20px 16px 32px !important;
          width: 100%;
          box-sizing: border-box;
        }

        .auth-form-card {
          width: 100% !important;
          max-width: 100% !important;
          padding: 20px 16px !important;
          box-sizing: border-box;
        }

        input, select, textarea {
          font-size: 16px !important;
        }

        .btn-primary, .btn-outline, .google-button, .wa-btn {
          min-height: 46px;
          touch-action: manipulation;
        }

        .header-inner {
          padding: 10px 14px !important;
          gap: 8px !important;
          flex-wrap: wrap;
        }

        .exact-logo {
          max-height: 38px !important;
          width: auto !important;
        }

        .access-context {
          display: none !important;
        }

        .header-actions {
          margin-left: auto;
          gap: 6px !important;
        }

        .guide-btn {
          display: none !important;
        }

        .hero-content {
          padding: 28px 16px !important;
        }

        .hero-content h1 {
          font-size: 28px !important;
          line-height: 1.2 !important;
        }

        .hero-actions {
          flex-direction: column;
          width: 100%;
        }

        .hero-actions button {
          width: 100%;
          justify-content: center;
        }

        .hero-proof {
          gap: 12px !important;
          flex-wrap: wrap;
        }

        .search-filter,
        .form-grid,
        .checkout-grid,
        .profile-cols,
        .story-grid,
        .farmer-layout,
        .dashboard-grid,
        .seller-profile-grid,
        .price-compare-grid {
          grid-template-columns: 1fr !important;
          flex-direction: column !important;
        }

        .modal-backdrop {
          padding: 10px !important;
          align-items: flex-end !important;
        }

        .modal, .modal-wide {
          width: 100% !important;
          max-width: 100% !important;
          max-height: 90dvh !important;
          overflow-y: auto !important;
          border-radius: 18px 18px 12px 12px !important;
          padding: 20px 16px !important;
          box-sizing: border-box;
        }

        .payment-bar {
          flex-direction: column !important;
          gap: 10px !important;
          align-items: stretch !important;
        }

        .app {
          padding-bottom: 84px;
        }

        .floating-feedback-btn {
          bottom: 76px;
          right: 12px;
          padding: 8px 13px;
          font-size: 12px;
        }
      }
    `}</style>
  );
}

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    map: (
      <>
        <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z" />
        <path d="M9 3v15M15 6v15" />
      </>
    ),
    bell: (
      <>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ),
    truck: (
      <>
        <path d="M3 5h11v12H3zM14 9h4l3 4v4h-7z" />
        <circle cx="7" cy="18" r="2" />
        <circle cx="18" cy="18" r="2" />
      </>
    ),
    home: (
      <>
        <path d="m3 11 9-8 9 8" />
        <path d="M5 10v11h14V10M9 21v-7h6v7" />
      </>
    ),
    star: <path d="m12 2 3 6 7 .9-5 4.8 1.3 6.8L12 17.3l-6.3 3.2L7 13.7 2 8.9 9 8Z" />,
    heart: (
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    ),
    store: (
      <>
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </>
    ),
    shield: (
      <>
        <path d="M12 3 4 6v6c0 5 3.4 8 8 10 4.6-2 8-5 8-10V6Z" />
        <path d="m8 12 2.5 2.5L16 9" />
      </>
    ),
    phone: (
      <path d="M6 3h4l2 5-3 2a15 15 0 0 0 5 5l2-3 5 2v4c0 2-2 3-4 3C9 20 4 15 3 7c0-2 1-4 3-4Z" />
    ),
    arrow: <path d="m9 18 6-6-6-6" />,
    check: <path d="m5 12 4 4L19 6" />,
    camera: (
      <>
        <path d="M4 7h4l2-3h4l2 3h4v13H4Z" />
        <circle cx="12" cy="13" r="4" />
      </>
    ),
    card: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18M7 15h4" />
      </>
    ),
    x: (
      <>
        <path d="m6 6 12 12M18 6 6 18" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {paths[name]}
    </svg>
  );
}

function Logo() {
  return (
    <div className="logo-wrap" aria-label="TemuTani — Jalur Singkat Panen Hebat">
      <img
        className="exact-logo"
        src="/assets/temutani-logo-exact-lockup-4k.jpg"
        alt="TemuTani — Jalur Singkat Panen Hebat"
        style={{
          backgroundColor: "#422E1C",
          borderWidth: "0px",
          borderStyle: "none",
          borderRadius: "10px",
          boxShadow: "rgba(0, 0, 0, 0.25) 0px 4px 4px 0px",
          objectFit: "contain",
        }}
      />
    </div>
  );
}

function Badge({ children, tone = "green" }: { children: React.ReactNode; tone?: string }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

function ModalShell({
  children,
  close,
  wide = false,
}: {
  children: React.ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <div className={`modal ${wide ? "modal-wide" : ""}`} onMouseDown={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={close} aria-label="Tutup">
          <Icon name="x" />
        </button>
        {children}
      </div>
    </div>
  );
}

function ProductCard({
  p,
  onSelectDetail,
  onSeller,
  priorityActive,
  prioritySeconds,
  isSaved,
  onToggleSave,
}: {
  p: Product;
  onSelectDetail: (p: Product) => void;
  onSeller: (p: Product) => void;
  priorityActive: boolean;
  prioritySeconds: number;
  isSaved: boolean;
  onToggleSave: (id: number) => void;
}) {
  return (
    <article className="product-card">
      <div
        className="product-image"
        style={{ cursor: "pointer" }}
        onClick={() => onSelectDetail(p)}
      >
        <img src={p.image} alt={`${p.name} dari ${p.location}`} loading="lazy" />
        <div className="image-badges">
          {p.promoted && <Badge tone="gold">Dipromosikan · Pro/Ads</Badge>}
          {p.fresh && priorityActive && (
            <Badge tone="red">
              Baru Diunggah · Sisa Prioritas {Math.floor(prioritySeconds / 3600)}j{" "}
              {Math.floor((prioritySeconds % 3600) / 60)}m
            </Badge>
          )}
        </div>
        <button
          className={`heart ${isSaved ? "loved" : ""}`}
          aria-label={isSaved ? "Hapus dari panen disukai" : "Simpan ke panen disukai"}
          title={isSaved ? "Tersimpan di Panen Disukai" : "Simpan ke Panen Disukai"}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(p.id);
          }}
        >
          {isSaved ? "♥" : "♡"}
        </button>
      </div>
      <div className="product-content">
        <div className="product-kicker">{p.name}</div>
        <h3 style={{ cursor: "pointer" }} onClick={() => onSelectDetail(p)}>
          {p.variant}
        </h3>
        <button className="seller-row" onClick={() => onSeller(p)}>
          <div className="seller-avatar">{p.farmer.slice(0, 1)}</div>
          <div>
            <b>{p.farmer}</b>
            <small>{p.location}</small>
          </div>
          {p.verified && (
            <span className="verified">
              <Icon name="shield" size={14} /> Terverifikasi
            </span>
          )}
        </button>
        <div className="rating">
          <Icon name="star" size={15} />
          <b>{p.rating}</b>
          <span> · Mitra Terverifikasi</span>
        </div>
        <div className="specs">
          {p.specs.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
        <div className="stock-line">
          <span>Stok siap panen</span>
          <b>{fmt(p.stock)} kg</b>
        </div>
        <div className="price-row">
          <div>
            <span>Mulai dari</span>
            <strong>{rupiah(p.price)}</strong>
            <small>/kg</small>
          </div>
          <button
            className="btn-icon"
            onClick={() => onSelectDetail(p)}
            aria-label={`Lihat detail ${p.name}`}
          >
            <Icon name="arrow" />
          </button>
        </div>
      </div>
    </article>
  );
}

function Header({
  role,
  open,
  loggedIn,
  userEmail,
  userName,
  profilePhoto,
  onLogoutAdmin,
  savedCount,
  onOpenSaved,
  isVendorPro,
  isFarmerPro,
  onOpenProModal,
}: {
  role: Role;
  open: (m: Modal) => void;
  loggedIn: boolean;
  userEmail: string;
  userName: string;
  profilePhoto?: string;
  onLogoutAdmin: () => void;
  savedCount: number;
  onOpenSaved: () => void;
  isVendorPro: boolean;
  isFarmerPro: boolean;
  onOpenProModal: (target: ProTargetRole) => void;
}) {
  const defaultAccounts: Record<Role, { name: string; label: string; initials: string }> = {
    vendor: {
      name: userName || "Akun Vendor",
      label: isVendorPro ? "Vendor PRO ⭐" : "Akun Vendor (Pembeli)",
      initials: "VN",
    },
    farmer: {
      name: userName || "Toko Petani",
      label: isFarmerPro ? "Petani PRO ⭐" : "Akun Petani (Toko)",
      initials: "PT",
    },
    owner: { name: "Admin TemuTani", label: "Admin Internal", initials: "AT" },
  };
  const account = defaultAccounts[role];
  const initials = account.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="topbar">
      <div className="header-inner">
        <Logo />
        <div className="access-context">
          <Icon name="shield" size={17} />
          <div>
            <b>{account.label}</b>
            <span>
              {role === "farmer"
                ? "Akun Petani · Kelola panen, penawaran RFQ & pesanan masuk"
                : role === "owner"
                  ? "Mode Administrator Privat"
                  : userEmail || "Akun khusus peran Vendor B2B"}
            </span>
          </div>
        </div>
        <div className="header-actions">
          {role === "vendor" && !isVendorPro && (
            <button
              className="btn-primary small"
              style={{ background: "#b45309" }}
              onClick={() => onOpenProModal("vendor")}
            >
              ⭐ Upgrade Vendor Pro
            </button>
          )}
          {role === "farmer" && !isFarmerPro && (
            <button
              className="btn-primary small"
              style={{ background: "#b45309" }}
              onClick={() => onOpenProModal("farmer")}
            >
              ⭐ Upgrade Petani Pro
            </button>
          )}
          {role === "vendor" && (
            <button
              className="guide-btn"
              onClick={onOpenSaved}
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <span style={{ color: "#dc2626", fontSize: 15 }}>♥</span> Disukai ({savedCount})
            </button>
          )}
          {role === "owner" && (
            <button className="btn-outline small" onClick={onLogoutAdmin}>
              Keluar Mode Admin
            </button>
          )}
          <button className="profile-chip" onClick={() => open(loggedIn ? "account" : "login")}>
            <span>{profilePhoto ? <img src={profilePhoto} alt="" /> : initials}</span>
            <div>
              <small>{loggedIn ? account.label : "Belum masuk"}</small>
              <b>{loggedIn ? account.name : "Login"}</b>
            </div>
            <Icon name="arrow" size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}

function VolumeMatcher({
  products,
  onOrder,
}: {
  products: Product[];
  onOrder: (amount: number, label?: string) => void;
}) {
  const [kg, setKg] = useState(1000);
  const [expanded, setExpanded] = useState(false);

  const berasSuppliers = products.filter((p) => p.name === "Beras Toba");
  const totalAvailableBeras = berasSuppliers.reduce((acc, p) => acc + p.stock, 0);
  const unit = berasSuppliers[0]?.price || 14800;
  const subtotal = kg * unit;
  const fee = subtotal * 0.03;
  const aggregation = kg * 250;

  return (
    <section className="volume-card section-shell">
      <button className="volume-mobile-toggle" onClick={() => setExpanded((value) => !value)}>
        <span>
          <small>VOLUME MATCHING</small>
          <b>Agregasi {fmt(kg)} kg Beras Toba</b>
        </span>
        <span>{expanded ? "Tutup" : "Lihat simulasi"}</span>
      </button>
      <div className="volume-intro">
        <Badge tone="sage">TEKNOLOGI AGREGASI TEMUTANI</Badge>
        <SplitWordTitle text="Satu pesanan besar. Banyak panen lokal." />
        <p>Kami mencocokkan target volume bisnis Anda dengan stok beberapa petani terverifikasi.</p>
        <div className="volume-input">
          <label>Target kebutuhan</label>
          <div>
            <input
              type="number"
              min="100"
              step="50"
              value={kg}
              onChange={(e) => setKg(+e.target.value || 0)}
            />
            <span>kg</span>
          </div>
          <small>
            Beras Lokal Toba · Stok aktif di sistem: {fmt(totalAvailableBeras)} kg
          </small>
        </div>
      </div>
      <div className={`matching-panel ${expanded ? "expanded" : ""}`}>
        {berasSuppliers.length === 0 ? (
          <div style={{ padding: "24px 12px", textAlign: "center", color: "#475569" }}>
            <b>Menunggu Stok Petani Beras Toba</b>
            <p style={{ fontSize: 13, marginTop: 6 }}>
              Daftar petani pemasok untuk Volume Matching akan muncul otomatis setelah petani
              mengunggah stok Beras Toba.
            </p>
          </div>
        ) : (
          <>
            <div className="match-top">
              <div>
                <span>Volume terpenuhi</span>
                <strong>
                  {fmt(Math.min(kg, totalAvailableBeras))} kg <small>/ {fmt(kg)} kg</small>
                </strong>
              </div>
              <div className="match-percent">
                {Math.min(100, Math.round((totalAvailableBeras / Math.max(1, kg)) * 100))}%
              </div>
            </div>
            <div className="progress">
              <i
                style={{
                  width: `${Math.min(100, Math.round((totalAvailableBeras / Math.max(1, kg)) * 100))}%`,
                }}
              />
            </div>
            <div className="suppliers">
              {berasSuppliers.slice(0, 3).map((sup, i) => (
                <div key={sup.id}>
                  <span className="number">{i + 1}</span>
                  <div>
                    <b>{sup.farmer}</b>
                    <small>{sup.location}</small>
                  </div>
                  <strong>{fmt(sup.stock)} kg</strong>
                </div>
              ))}
            </div>
            <div className="costs">
              <div>
                <span>Subtotal panen</span>
                <b>{rupiah(subtotal)}</b>
              </div>
              <div>
                <span>Biaya layanan (3%)</span>
                <b>{rupiah(fee)}</b>
              </div>
              <div>
                <span>Jasa agregasi (Rp250/kg)</span>
                <b>{rupiah(aggregation)}</b>
              </div>
              <div className="cost-total">
                <span>Total estimasi</span>
                <strong>{rupiah(subtotal + fee + aggregation)}</strong>
              </div>
            </div>
            <button
              className="btn-primary full"
              onClick={() =>
                onOrder(subtotal + fee + aggregation, `Agregasi Beras Toba · ${fmt(kg)} kg`)
              }
            >
              Ajukan Pesanan Agregasi <Icon name="arrow" />
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function StoreDirectoryByCommodity({
  products,
  onOpenStore,
  searchQuery,
}: {
  products: Product[];
  onOpenStore: (account: AccountProfile) => void;
  searchQuery: string;
}) {
  const [selectedCommodityTab, setSelectedCommodityTab] = useState<string>("Semua");

  const storesByCommodity = useMemo(() => {
    const map: Record<string, AccountProfile[]> = {};
    Object.keys(commodityInfo).forEach((comm) => {
      const matchingFarmers = Array.from(
        new Set(products.filter((p) => p.name === comm).map((p) => p.farmer)),
      );
      map[comm] = matchingFarmers
        .map((farmerName) => {
          const sampleProduct = products.find((p) => p.farmer === farmerName)!;
          return sellerFromProduct(sampleProduct);
        })
        .filter((acc) =>
          searchQuery.trim()
            ? acc.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
              comm.toLowerCase().includes(searchQuery.toLowerCase()) ||
              acc.location.toLowerCase().includes(searchQuery.toLowerCase())
            : true,
        );
    });
    return map;
  }, [products, searchQuery]);

  const commoditiesToShow =
    selectedCommodityTab === "Semua" ? Object.keys(commodityInfo) : [selectedCommodityTab];

  return (
    <section className="verified-accounts section-shell" id="store-directory">
      <div className="section-heading">
        <div>
          <span className="eyebrow">DIREKTORI TOKO PETANI PER KOMODITAS</span>
          <SplitWordTitle text="Cari Toko Petani & Lihat Hasil Panennya" />
          <p>
            Pilih komoditas atau ketik nama toko. Klik toko untuk melihat profil, penilaian, dan
            seluruh komoditas yang diunggahnya.
          </p>
        </div>
        <Badge tone="green">
          <Icon name="shield" size={13} /> Toko Terverifikasi
        </Badge>
      </div>

      {products.length === 0 ? (
        <div className="empty-state-card">
          <b>Belum ada toko petani yang menayangkan komoditas saat ini</b>
          <p style={{ fontSize: 13, margin: "6px auto 0", maxWidth: 480 }}>
            Daftar toko petani dan kelompok tani Toba–Samosir akan otomatis tampil di sini segera
            setelah mitra petani mendaftarkan akun dan mengunggah hasil panennya.
          </p>
        </div>
      ) : (
        <>
          <div className="category-scroll" style={{ marginBottom: 16 }}>
            {["Semua", ...Object.keys(commodityInfo)].map((c) => (
              <button
                key={c}
                className={selectedCommodityTab === c ? "active" : ""}
                onClick={() => setSelectedCommodityTab(c)}
              >
                Toko {c === "Semua" ? "Semua Komoditas" : c}
              </button>
            ))}
          </div>

          {commoditiesToShow.map((comm) => {
            const stores = storesByCommodity[comm] || [];
            if (stores.length === 0) return null;
            return (
              <div key={comm} className="store-commodity-group">
                <div className="store-commodity-header">
                  <div>
                    <Badge tone="sage">KOMODITAS: {comm.toUpperCase()}</Badge>
                    <small style={{ display: "block", marginTop: 4, color: "#5c665c" }}>
                      {stores.length} toko petani menyediakan {comm}
                    </small>
                  </div>
                </div>
                <div className="store-commodity-list">
                  {stores.map((account, idx) => {
                    const storeItemsCount = products.filter((p) => p.farmer === account.name).length;
                    return (
                      <AnimatedCard key={`${comm}-${account.name}`} index={idx}>
                        <button
                          className="store-mini-card"
                          onClick={() => onOpenStore(account)}
                        >
                          <span className="account-preview-avatar">
                            {account.name
                              .split(" ")
                              .map((part) => part[0])
                              .join("")
                              .slice(0, 2)}
                          </span>
                          <div style={{ flex: 1 }}>
                            <b style={{ display: "block", fontSize: 14, color: "#223322" }}>
                              {account.name}
                            </b>
                            <small style={{ display: "block", color: "#5e6a5e", fontSize: 12 }}>
                              {account.location}
                            </small>
                            <div
                              style={{
                                display: "flex",
                                gap: 10,
                                marginTop: 4,
                                fontSize: 12,
                                fontWeight: 700,
                                color: "#2d5233",
                              }}
                            >
                              <span>★ {account.rating}</span>
                              <span>· {storeItemsCount} komoditas diupload</span>
                            </div>
                          </div>
                          <Icon name="arrow" size={16} />
                        </button>
                      </AnimatedCard>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}

function SavedHarvestsPage({
  products,
  savedIds,
  onToggleSave,
  onSelectDetail,
  onSeller,
  onBackToCatalog,
}: {
  products: Product[];
  savedIds: number[];
  onToggleSave: (id: number) => void;
  onSelectDetail: (p: Product) => void;
  onSeller: (p: Product) => void;
  onBackToCatalog: () => void;
}) {
  const savedProducts = products.filter((p) => savedIds.includes(p.id));
  const [filterCat, setFilterCat] = useState("Semua");

  const categoriesInSaved = useMemo(() => {
    return ["Semua", ...Array.from(new Set(savedProducts.map((p) => p.name)))];
  }, [savedProducts]);

  const displayed =
    filterCat === "Semua" ? savedProducts : savedProducts.filter((p) => p.name === filterCat);

  return (
    <main className="sub-page section-shell">
      <div className="page-title">
        <Badge tone="red">♥ PANEN YANG DISUKAI / DISIMPAN</Badge>
        <SplitWordTitle as="h1" text="Daftar Panen Favorit Anda" />
        <p>
          Semua komoditas yang Anda tandai dengan simbol hati tersimpan di sini agar mudah dipantau
          harganya dan dipesan kapan saja.
        </p>
      </div>

      {savedProducts.length === 0 ? (
        <div className="empty-state-card">
          <div style={{ fontSize: 38, color: "#dc2626", marginBottom: 8 }}>♡</div>
          <h3>Belum ada panen yang disukai</h3>
          <p style={{ color: "#555", maxWidth: 420, margin: "6px auto 18px" }}>
            Tekan ikon hati (♡) pada kartu komoditas di katalog untuk menyimpannya ke daftar ini.
          </p>
          <button className="btn-primary" onClick={onBackToCatalog}>
            Jelajahi Katalog Panen <Icon name="arrow" />
          </button>
        </div>
      ) : (
        <>
          <div className="category-scroll" style={{ marginBottom: 18 }}>
            {categoriesInSaved.map((c) => (
              <button
                key={c}
                className={filterCat === c ? "active" : ""}
                onClick={() => setFilterCat(c)}
              >
                {c} (
                {c === "Semua"
                  ? savedProducts.length
                  : savedProducts.filter((p) => p.name === c).length}
                )
              </button>
            ))}
          </div>
          <div className="product-grid">
            {displayed.map((p, idx) => (
              <AnimatedCard key={p.id} index={idx}>
                <ProductCard
                  p={p}
                  onSelectDetail={onSelectDetail}
                  onSeller={onSeller}
                  priorityActive={false}
                  prioritySeconds={0}
                  isSaved={true}
                  onToggleSave={onToggleSave}
                />
              </AnimatedCard>
            ))}
          </div>
        </>
      )}
    </main>
  );
}

function VendorView({
  open,
  products,
  setSelected,
  addOrder,
  nav,
  setNav,
  setSelectedAccount,
  profilePhoto,
  userName,
  userEmail,
  ordersList,
  onUploadQcPhoto,
  rfqsList,
  savedIds,
  onToggleSave,
  isVendorPro,
  onOpenProModal,
}: {
  open: (m: Modal) => void;
  products: Product[];
  setSelected: (p: Product) => void;
  addOrder: (v: number, label?: string) => void;
  nav: Nav;
  setNav: (n: Nav) => void;
  setSelectedAccount: (account: AccountProfile) => void;
  profilePhoto?: string;
  userName: string;
  userEmail: string;
  ordersList: OrderItem[];
  onUploadQcPhoto: (orderId: string, file: File) => void;
  rfqsList: RfqItem[];
  savedIds: number[];
  onToggleSave: (id: number) => void;
  isVendorPro: boolean;
  onOpenProModal: (target: ProTargetRole) => void;
}) {
  const [category, setCategory] = useState("Semua");
  const [region, setRegion] = useState("Semua Wilayah");
  const [critical, setCritical] = useState(false);
  const [sort, setSort] = useState("rating");
  const [search, setSearch] = useState("");
  const [prioritySeconds, setPrioritySeconds] = useState(23 * 3600 + 59 * 60);
  const priorityActive = prioritySeconds > 0;

  useEffect(() => {
    if (!priorityActive) return;
    const timer = window.setInterval(
      () => setPrioritySeconds((seconds) => Math.max(0, seconds - 1)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [priorityActive]);

  const filtered = useMemo(() => {
    let list = products.filter(
      (p) =>
        (category === "Semua" || p.name === category) &&
        (p.farmer.toLowerCase().includes(search.toLowerCase()) ||
          p.name.toLowerCase().includes(search.toLowerCase()) ||
          p.variant.toLowerCase().includes(search.toLowerCase()) ||
          p.location.toLowerCase().includes(search.toLowerCase())),
    );
    if (region === "Kab. Toba") list = list.filter((p) => p.location.includes("Toba"));
    if (region === "Kab. Samosir") list = list.filter((p) => p.location.includes("Samosir"));
    if (critical) list = list.filter((p) => p.name.includes("Cabai") || p.name === "Andaliman");
    return [...list].sort((a, b) => {
      const aPriority = Number(a.promoted) * 2 + Number(a.fresh && priorityActive);
      const bPriority = Number(b.promoted) * 2 + Number(b.fresh && priorityActive);
      if (sort === "new" && priorityActive)
        return Number(b.fresh) - Number(a.fresh) || bPriority - aPriority || b.rating - a.rating;
      return (
        bPriority - aPriority || Number(b.verified) - Number(a.verified) || b.rating - a.rating
      );
    });
  }, [products, category, region, critical, sort, search, priorityActive]);

  const openProductDetail = (p: Product) => {
    setSelected(p);
    open("productDetail");
  };
  const openSeller = (account: AccountProfile) => {
    setSelectedAccount(account);
    open("seller");
  };

  if (nav === "disukai")
    return (
      <SavedHarvestsPage
        products={products}
        savedIds={savedIds}
        onToggleSave={onToggleSave}
        onSelectDetail={openProductDetail}
        onSeller={(product) => openSeller(sellerFromProduct(product))}
        onBackToCatalog={() => setNav("beranda")}
      />
    );
  if (nav === "profil")
    return (
      <ProfilePage
        open={open}
        profilePhoto={profilePhoto}
        userName={userName}
        userEmail={userEmail}
        savedCount={savedIds.length}
        onOpenSaved={() => setNav("disukai")}
        isVendorPro={isVendorPro}
        onOpenProModal={onOpenProModal}
      />
    );
  if (nav === "notifikasi") return <Notifications rfqsList={rfqsList} isVendorPro={isVendorPro} isFarmerPro={false} />;
  if (nav === "pengantaran")
    return (
      <MyOrders
        open={open}
        ordersList={ordersList}
        onUploadQcPhoto={onUploadQcPhoto}
        rfqsList={rfqsList}
      />
    );
  if (nav === "detail") return <DetailsPage />;

  const totalStockKg = products.reduce((sum, p) => sum + p.stock, 0);
  const activeFarmersCount = new Set(products.map((p) => p.farmer)).size;
  const urgentProducts = products.filter(
    (p) => p.name.includes("Cabai") || p.name === "Andaliman",
  );

  return (
    <>
      <section className="hero">
        <img src={lakeToba} alt="Pemandangan hijau kawasan Danau Toba" />
        <div className="hero-overlay" />
        <div className="hero-content">
          <Badge tone="light">PASAR B2B PERTANIAN TOBA–SAMOSIR</Badge>
          <h1>
            Horas! Jalur singkat
            <br />
            untuk <em>panen hebat.</em>
          </h1>
          <p>
            Temukan pasokan komoditas lokal berkualitas langsung dari petani terverifikasi di
            tepian Danau Toba.
          </p>
          <div className="hero-actions">
            <button
              className="btn-primary"
              onClick={() =>
                document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" })
              }
            >
              Jelajahi Katalog Panen <Icon name="arrow" />
            </button>
            <button className="btn-glass" onClick={() => onOpenProModal("vendor")}>
              <Icon name="star" />{" "}
              {isVendorPro ? "Vendor Pro Aktif ⭐" : "Paket Vendor Pro"}
            </button>
          </div>
          <div className="hero-proof">
            <div>
              <strong>{activeFarmersCount}</strong>
              <span>Toko petani aktif</span>
            </div>
            <i />
            <div>
              <strong>{fmt(totalStockKg)} kg</strong>
              <span>Stok tersedia</span>
            </div>
            <i />
            <div>
              <strong>100%</strong>
              <span>Langsung dari petani</span>
            </div>
          </div>
        </div>
        <div className="hero-caption">
          <span>Danau Toba, Sumatera Utara</span>
          <small>Jantung pertanian dataran tinggi Batak</small>
        </div>
        <div className="gorga-trim" />
      </section>

      <div className="filter-wrap">
        <div className="search-filter section-shell">
          <div className="search-box">
            <Icon name="search" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama toko petani, komoditas, atau wilayah..."
            />
          </div>
          <select value={region} onChange={(e) => setRegion(e.target.value)}>
            <option>Semua Wilayah</option>
            <option>Kab. Toba</option>
            <option>Kab. Samosir</option>
          </select>
          <label className="toggle">
            <input
              type="checkbox"
              checked={critical}
              onChange={(e) => setCritical(e.target.checked)}
            />
            <i />
            <span>Prioritaskan masa simpan</span>
          </label>
        </div>
        <div className="category-scroll section-shell">
          {["Semua", ...Object.keys(commodityInfo)].map((c) => (
            <button
              className={category === c ? "active" : ""}
              onClick={() => setCategory(c)}
              key={c}
            >
              {c}
            </button>
          ))}
          <button
            className="active"
            style={{ background: "#fee2e2", color: "#b91c1c", borderColor: "#fca5a5" }}
            onClick={() => setNav("disukai")}
          >
            ♥ Panen Disukai ({savedIds.length})
          </button>
        </div>
      </div>

      <main>
        {urgentProducts.length > 0 && (
          <section className="urgency-strip section-shell">
            <div className="urgency-title">
              <span>{String(urgentProducts.length).padStart(2, "0")}</span>
              <div>
                <Badge tone="amber">SERAP CEPAT</Badge>
                <h3>Panen dengan masa simpan kritis</h3>
                <p>Bantu kurangi susut pangan lokal.</p>
              </div>
            </div>
            {urgentProducts.slice(0, 2).map((u) => (
              <button
                key={u.id}
                className="urgent-item"
                onClick={() => openProductDetail(u)}
              >
                <img src={u.image} alt={u.name} loading="lazy" />
                <div>
                  <b>{u.name} ({u.variant})</b>
                  <small>{u.farmer} · {u.location}</small>
                  <span>
                    Stok {fmt(u.stock)} kg · {rupiah(u.price)}/kg
                  </span>
                </div>
                <Icon name="arrow" />
              </button>
            ))}
          </section>
        )}

        <StoreDirectoryByCommodity
          products={products}
          onOpenStore={openSeller}
          searchQuery={search}
        />

        <VolumeMatcher products={products} onOrder={addOrder} />

        <section className="catalog section-shell" id="catalog">
          <div className="section-heading">
            <div>
              <span className="eyebrow">PANEN PILIHAN TERBAIK</span>
              <SplitWordTitle text="Komoditas segar dari tanah Batak" />
              <p>
                Tekan simbol hati (♡) untuk menyimpan panen ke daftar favorit Anda, atau klik nama
                toko untuk melihat seluruh komoditasnya.
              </p>
            </div>
            <div className="sort-actions">
              <div className="sort-control">
                <label>Urutkan</label>
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="rating">Ads, baru, lalu bintang</option>
                  <option value="new">Terbaru (24 jam)</option>
                </select>
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="empty-state-card">
              <Badge tone="sage">KATALOG PANEN AKTIF</Badge>
              <h3 style={{ marginTop: 10 }}>Belum ada komoditas yang dipublikasikan</h3>
              <p style={{ color: "#555", maxWidth: 460, margin: "6px auto 0", fontSize: 13.5 }}>
                Hasil panen akan tampil secara otomatis di katalog ini setelah mitra petani
                mengunggah stok panen dari akun Toko Petani mereka.
              </p>
            </div>
          ) : (
            <div className="product-grid">
              {filtered.map((p, idx) => (
                <AnimatedCard key={p.id} index={idx}>
                  <ProductCard
                    p={p}
                    onSelectDetail={openProductDetail}
                    onSeller={(product) => openSeller(sellerFromProduct(product))}
                    priorityActive={priorityActive}
                    prioritySeconds={prioritySeconds}
                    isSaved={savedIds.includes(p.id)}
                    onToggleSave={onToggleSave}
                  />
                </AnimatedCard>
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}

function DetailsPage() {
  return (
    <main className="sub-page section-shell">
      <div className="page-title">
        <Badge tone="red">KENALI TEMUTANI</Badge>
        <SplitWordTitle as="h1" text="Jalur dagang yang lebih adil, dari huta ke bisnis Anda." />
        <p>
          TemuTani mempersingkat rantai pasok pertanian Toba–Samosir tanpa menghilangkan kedekatan
          antar manusianya.
        </p>
      </div>
      <div className="story-grid">
        <img src={farmerPhoto} alt="Petani TemuTani" />
        <div>
          <span className="eyebrow">CARA KAMI BEKERJA</span>
          <SplitWordTitle text="Petani tumbuh. Vendor tenang. Panen terserap." />
          {[
            "Satu akun terverifikasi sesuai peran (Vendor B2B atau Toko Petani)",
            "Pencocokan volume lintas kelompok tani & negosiasi kontrak B2B",
            "Pembayaran aman, bukti timbang foto & status transparan",
            "Dukungan logistik kawasan Danau Toba",
          ].map((x, i) => (
            <div className="story-step" key={x}>
              <span>0{i + 1}</span>
              <b>{x}</b>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

function Notifications({
  rfqsList,
  isVendorPro,
  isFarmerPro,
}: {
  rfqsList: RfqItem[];
  isVendorPro: boolean;
  isFarmerPro: boolean;
}) {
  const acceptedRfqs = rfqsList.filter((r) => r.status !== "Menunggu Respons");
  const totalNotif = 1 + acceptedRfqs.length + (isVendorPro ? 1 : 0) + (isFarmerPro ? 1 : 0);

  return (
    <main className="sub-page narrow section-shell">
      <div className="page-title">
        <Badge tone="amber">{totalNotif} PEMBARUAN</Badge>
        <SplitWordTitle as="h1" text="Notifikasi" />
        <p>Perkembangan transaksi, status langganan Pro, dan aktivitas akun Anda.</p>
      </div>
      <div className="notification-list">
        {isVendorPro && (
          <article className="notification">
            <span className="notif-dot green">
              <Icon name="star" />
            </span>
            <div>
              <b>Akun Vendor PRO Aktif Otomatis! 🎉</b>
              <p>
                Pembayaran ke E-Wallet DANA/GoPay telah terverifikasi otomatis. Nikmati bebas biaya
                admin &amp; akses prioritas panen baru.
              </p>
              <small>Aktif sekarang</small>
            </div>
          </article>
        )}
        {isFarmerPro && (
          <article className="notification">
            <span className="notif-dot green">
              <Icon name="star" />
            </span>
            <div>
              <b>Akun Petani PRO Aktif Otomatis! 🎉</b>
              <p>
                Toko Petani Anda kini memiliki lencana Pro &amp; tampil prioritas di halaman atas
                katalog.
              </p>
              <small>Aktif sekarang</small>
            </div>
          </article>
        )}
        {acceptedRfqs.map((r) => (
          <article className="notification" key={r.id}>
            <span className={`notif-dot ${r.status === "Diterima" ? "green" : "amber"}`}>
              <Icon name="bell" />
            </span>
            <div>
              <b>
                Penawaran {r.id} {r.status}
              </b>
              <p>
                {r.productName} ({r.qty} kg) · Harga disepakati {rupiah(r.offeredPrice)}/kg (
                {r.schedule})
              </p>
              <small>Baru saja</small>
            </div>
          </article>
        ))}
        <article className="notification">
          <span className="notif-dot green">
            <Icon name="shield" />
          </span>
          <div>
            <b>Selamat datang di TemuTani!</b>
            <p>Akun Anda siap digunakan untuk transaksi komoditas pertanian Toba–Samosir.</p>
            <small>Sistem</small>
          </div>
        </article>
      </div>
    </main>
  );
}

function MyOrders({
  open,
  ordersList,
  onUploadQcPhoto,
  rfqsList,
}: {
  open: (m: Modal) => void;
  ordersList: OrderItem[];
  onUploadQcPhoto: (orderId: string, file: File) => void;
  rfqsList: RfqItem[];
}) {
  const [tab, setTab] = useState("Semua");
  const visibleOrders =
    tab === "Semua" ? ordersList : ordersList.filter((o) => o.status === tab);

  return (
    <main className="sub-page section-shell">
      <div className="page-title">
        <Badge tone="sage">PESANAN &amp; NEGOSIASI SAYA</Badge>
        <SplitWordTitle as="h1" text="Pengantaran, bukti timbang & riwayat" />
        <p>Cek status pengiriman, unggah bukti timbang terima barang, dan pantau penawaran kontrak.</p>
      </div>
      <div className="order-tabs">
        {["Semua", "Sedang dicek", "Dikemas", "Dalam perjalanan", "Sampai"].map((x) => (
          <button key={x} className={tab === x ? "active" : ""} onClick={() => setTab(x)}>
            {x}
          </button>
        ))}
      </div>

      {visibleOrders.length === 0 ? (
        <div className="empty-state-card">
          <h3>Belum ada riwayat pesanan</h3>
          <p style={{ fontSize: 13, marginTop: 6 }}>
            Pesanan pembelian komoditas Anda akan muncul dan dapat dilacak di halaman ini.
          </p>
        </div>
      ) : (
        <div className="my-orders">
          {visibleOrders.map((o) => (
            <article key={o.id}>
              <div className="order-head">
                <div>
                  <small>
                    {o.id} · {o.farmer}
                  </small>
                  <h3>{o.item}</h3>
                </div>
                <Badge tone={o.step === 5 ? "green" : o.step >= 3 ? "amber" : "sage"}>
                  {o.status}
                </Badge>
              </div>
              <div className="mini-steps">
                {["Pesanan", "Dicek", "Dikemas", "Dikirim", "Sampai"].map((s, i) => (
                  <div key={s} className={i < o.step ? "done" : ""}>
                    <i>{i < o.step ? <Icon name="check" size={13} /> : i + 1}</i>
                    <span>{s}</span>
                  </div>
                ))}
              </div>

              <div className="qc-upload-box">
                <div>
                  <b style={{ fontSize: 12.5, display: "block", color: "#2d4a2f" }}>
                    Bukti Timbang &amp; Kondisi Barang (Quality Check)
                  </b>
                  <small style={{ color: "#5c665c", fontSize: 11.5 }}>
                    {o.qcPhoto
                      ? "Foto bukti timbang terlampir dan tersimpan di database."
                      : "Unggah foto timbangan / kondisi karung saat barang diterima."}
                  </small>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {o.qcPhoto && <img src={o.qcPhoto} alt="Bukti timbang" className="qc-thumb" />}
                  <label className="btn-outline small" style={{ cursor: "pointer" }}>
                    <Icon name="camera" size={14} /> {o.qcPhoto ? "Ganti Foto" : "Unggah Foto"}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onUploadQcPhoto(o.id, file);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="order-foot">
                <b>{o.value}</b>
                <div>
                  <button
                    className="btn-text"
                    onClick={() =>
                      window.open(
                        `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                          `Halo Admin TemuTani, saya ingin menanyakan status pesanan ${o.id} (${o.item}).`,
                        )}`,
                        "_blank",
                      )
                    }
                  >
                    Tanya via WhatsApp
                  </button>
                  {o.step === 5 && (
                    <button className="btn-primary small" onClick={() => open("review")}>
                      Beri penilaian
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {rfqsList.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <div className="section-heading">
            <div>
              <span className="eyebrow">NEGOSIASI HARGA &amp; KONTRAK (RFQ)</span>
              <SplitWordTitle text="Daftar Penawaran Partai Besar" />
            </div>
          </div>
          <div className="my-orders">
            {rfqsList.map((r) => (
              <article key={r.id}>
                <div className="order-head">
                  <div>
                    <small>
                      {r.id} · {r.schedule}
                    </small>
                    <h3>
                      {r.productName} ({r.variant}) · {fmt(r.qty)} kg
                    </h3>
                  </div>
                  <Badge
                    tone={
                      r.status === "Diterima"
                        ? "green"
                        : r.status === "Ditolak"
                          ? "red"
                          : "amber"
                    }
                  >
                    {r.status}
                  </Badge>
                </div>
                <div className="order-foot">
                  <span>
                    Harga diajukan: <b>{rupiah(r.offeredPrice)}/kg</b>{" "}
                    <small style={{ textDecoration: "line-through", opacity: 0.7 }}>
                      ({rupiah(r.originalPrice)}/kg)
                    </small>
                  </span>
                  <b>Total: {rupiah(r.qty * r.offeredPrice)}</b>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

function ProfilePage({
  open,
  profilePhoto,
  userName,
  userEmail,
  savedCount,
  onOpenSaved,
  isVendorPro,
  onOpenProModal,
}: {
  open: (m: Modal) => void;
  profilePhoto?: string;
  userName: string;
  userEmail: string;
  savedCount: number;
  onOpenSaved: () => void;
  isVendorPro: boolean;
  onOpenProModal: (target: ProTargetRole) => void;
}) {
  const displayName = userName || "Akun Vendor B2B";
  return (
    <main className="sub-page section-shell profile-page">
      <div className="profile-cover gorga-trim" />
      <div className="profile-main">
        <div className="profile-avatar-lg">
          {profilePhoto ? <img src={profilePhoto} alt="Foto profil" /> : "VN"}
          <button onClick={() => open("profile")}>
            <Icon name="camera" size={17} />
          </button>
        </div>
        <div className="profile-identity">
          <div>
            <Badge tone="gold">
              <Icon name="star" size={13} /> {isVendorPro ? "VENDOR PRO AKTIF" : "Vendor B2B"}
            </Badge>
            <Badge tone="green">
              <Icon name="shield" size={13} /> Terverifikasi
            </Badge>
          </div>
          <h1>{displayName}</h1>
          <p>
            Akun pembeli B2B untuk pemenuhan pasokan bahan pangan lokal langsung dari petani
            Toba–Samosir.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {!isVendorPro && (
            <button
              className="btn-primary"
              style={{ background: "#b45309" }}
              onClick={() => onOpenProModal("vendor")}
            >
              ⭐ Upgrade Vendor Pro
            </button>
          )}
          <button className="btn-outline" onClick={() => open("profile")}>
            Edit profil
          </button>
        </div>
      </div>

      <div className="profile-cols">
        <section>
          <h3>Informasi usaha</h3>
          {[
            ["Nama usaha", displayName],
            ["Status Keanggotaan", isVendorPro ? "Vendor PRO (Aktif Otomatis)" : "Vendor Reguler"],
            ["Panen disukai", `${savedCount} komoditas tersimpan`],
            ["Email", userEmail || "vendor@temutani.id"],
            ["Wilayah operasional", "Toba & Samosir, Sumatera Utara"],
          ].map((x) => (
            <div key={x[0]} className="info-row">
              <span>{x[0]}</span>
              <b>{x[1]}</b>
            </div>
          ))}
          <button
            className="btn-outline full"
            style={{ marginTop: 12 }}
            onClick={onOpenSaved}
          >
            ♥ Lihat {savedCount} Panen yang Disukai
          </button>
        </section>
        <section>
          <h3>Keuntungan Vendor B2B</h3>
          {[
            ["Akses langsung", "Tanpa perantara tengkulak"],
            ["Volume Matching", "Gabung stok lintas kelompok tani"],
            ["Kontrak RFQ", "Negosiasi harga & jadwal kirim rutin"],
          ].map((x) => (
            <div key={x[0]} className="info-row">
              <span>{x[0]}</span>
              <b>{x[1]}</b>
            </div>
          ))}
        </section>
      </div>
      <section className="account-settings">
        <h3>Pengaturan akun</h3>
        {["Ubah kata sandi", "Kelola notifikasi", "Keamanan & perangkat", "Hapus akun"].map(
          (x, i) => (
            <button
              key={x}
              className={i === 3 ? "danger" : ""}
              onClick={() =>
                x === "Ubah kata sandi"
                  ? open("changePassword")
                  : x === "Hapus akun"
                    ? open("deleteAccount")
                    : undefined
              }
            >
              <span>{x}</span>
              <Icon name="arrow" />
            </button>
          ),
        )}
      </section>
    </main>
  );
}

function FarmerView({
  addProduct,
  products,
  rfqsList,
  onRespondRfq,
  farmerTab,
  setFarmerTab,
  userName,
  farmerVerification,
  isFarmerPro,
  onOpenProModal,
}: {
  addProduct: (p: Product) => Promise<void>;
  products: Product[];
  rfqsList: RfqItem[];
  onRespondRfq: (id: string, decision: "Diterima" | "Ditolak") => void;
  farmerTab: FarmerTab;
  setFarmerTab: (tab: FarmerTab) => void;
  userName: string;
  farmerVerification: FarmerVerificationData | null;
  isFarmerPro: boolean;
  onOpenProModal: (target: ProTargetRole) => void;
}) {
  const [commodity, setCommodity] = useState(
    farmerVerification?.primaryCommodity || "Beras Toba",
  );
  const [variantInput, setVariantInput] = useState("");
  const [stockInput, setStockInput] = useState("500");
  const [priceInput, setPriceInput] = useState("14800");
  const [locationInput, setLocationInput] = useState(
    farmerVerification?.farmLocation || "Balige, Toba",
  );
  const [notesInput, setNotesInput] = useState("");
  const [harvestPhotoFile, setHarvestPhotoFile] = useState<File | null>(null);
  const [harvestPhotoPreview, setHarvestPhotoPreview] = useState<string>("");
  const [harvestPhotoName, setHarvestPhotoName] = useState<string>("");
  const [photoError, setPhotoError] = useState<string>("");
  const [isUploading, setIsUploading] = useState(false);
  const [published, setPublished] = useState(false);

  const perishable = commodity.includes("Cabai") || commodity === "Andaliman";
  const farmerDisplayName =
    farmerVerification?.farmGroupName || userName || "Kelompok Tani Mitra";
  const myProducts = products.filter((p) => p.farmer === farmerDisplayName);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!harvestPhotoFile && !harvestPhotoPreview) {
      setPhotoError(
        "Silakan unggah foto hasil panen Anda terlebih dahulu agar pembeli dapat melihat kondisi barang.",
      );
      return;
    }

    setPhotoError("");
    setIsUploading(true);

    let permanentImageUrl = harvestPhotoPreview || fallbackImageByCommodity[commodity];
    if (harvestPhotoFile) {
      permanentImageUrl = await uploadMediaFile(harvestPhotoFile, "panen");
    }

    await addProduct({
      id: Date.now(),
      name: commodity,
      variant: variantInput.trim() || "Panen Segar",
      farmer: farmerDisplayName,
      location: locationInput,
      rating: 5.0,
      stock: Number(stockInput) || 300,
      price: Number(priceInput) || commodityInfo[commodity as keyof typeof commodityInfo].price,
      specs: commodityInfo[commodity as keyof typeof commodityInfo].specs,
      image: permanentImageUrl,
      promoted: isFarmerPro,
      fresh: true,
      verified: true,
      harvestDate: "Baru dipanen",
      weeklyCapacity: Number(stockInput) || 500,
      notes:
        notesInput.trim() ||
        "Panen segar langsung dari lahan kelompok tani dengan sortir mutu siap kirim ke mitra usaha.",
    });

    setIsUploading(false);
    setPublished(true);
    setVariantInput("");
    setNotesInput("");
    setHarvestPhotoFile(null);
    setHarvestPhotoPreview("");
    setHarvestPhotoName("");
    setFarmerTab("inventory");
    setTimeout(() => setPublished(false), 4500);
  };

  return (
    <main className="farmer-page section-shell">
      <div className="farmer-welcome">
        <div>
          <Badge tone={isFarmerPro ? "gold" : "light"}>
            {isFarmerPro ? "TOKO PETANI PRO AKTIF ⭐" : "TOKO PETANI TERVERIFIKASI"}
          </Badge>
          <h1>Horas, {farmerDisplayName}!</h1>
          <p>
            {farmerVerification
              ? `Lahan ${farmerVerification.landAreaHa} Ha · ${farmerVerification.farmLocation} · NIK Terverifikasi`
              : "Kelola pesanan masuk, tanggapi negosiasi harga vendor, dan unggah hasil panen dengan foto asli."}
          </p>
          {!isFarmerPro && (
            <div style={{ marginTop: 10 }}>
              <button
                className="btn-primary small"
                style={{ background: "#b45309" }}
                onClick={() => onOpenProModal("farmer")}
              >
                ⭐ Upgrade Petani Pro (Rp49rb/bln)
              </button>
            </div>
          )}
        </div>
        <img src={farmerPhoto} alt="Petani Toba" />
      </div>

      <div className="order-tabs" style={{ marginBottom: 18 }}>
        <button
          className={farmerTab === "upload" ? "active" : ""}
          onClick={() => setFarmerTab("upload")}
        >
          1. Unggah Panen Baru
        </button>
        <button
          className={farmerTab === "inventory" ? "active" : ""}
          onClick={() => setFarmerTab("inventory")}
        >
          2. Etalase Toko Saya ({myProducts.length})
        </button>
        <button
          className={farmerTab === "orders" ? "active" : ""}
          onClick={() => setFarmerTab("orders")}
        >
          3. Pesanan &amp; Negosiasi (
          {rfqsList.filter((r) => r.status === "Menunggu Respons").length})
        </button>
      </div>

      {published && (
        <div className="success-banner">
          <Icon name="check" /> Panen beserta foto berhasil tersimpan ke database dan langsung
          tampil di katalog pembeli!
        </div>
      )}

      {farmerTab === "upload" && (
        <form className="harvest-form" onSubmit={submit} style={{ maxWidth: 760, margin: "0 auto" }}>
          <div className="form-title">
            <span>01</span>
            <div>
              <SplitWordTitle text="Publikasikan panen baru ke toko" />
              <p>Unggah foto hasil panen asli dan isi detail kualitas agar cepat diminati vendor.</p>
            </div>
          </div>

          <div>
            <label style={{ display: "block", marginBottom: 6, fontWeight: 700, fontSize: 13 }}>
              Foto Hasil Panen (Wajib)
            </label>
            <div className="harvest-photo-picker">
              {harvestPhotoPreview ? (
                <img
                  src={harvestPhotoPreview}
                  alt="Preview hasil panen"
                  className="harvest-photo-preview"
                />
              ) : (
                <div className="harvest-photo-placeholder">
                  <Icon name="camera" size={24} />
                  <span>Belum ada foto</span>
                </div>
              )}
              <div style={{ flex: 1, minWidth: 200 }}>
                <b style={{ display: "block", fontSize: 13.5, color: "#1f5124", marginBottom: 4 }}>
                  {harvestPhotoName
                    ? `Foto dipilih: ${harvestPhotoName}`
                    : "Ambil foto atau pilih dari galeri HP / komputer"}
                </b>
                <p style={{ margin: "0 0 10px", fontSize: 12, color: "#526052", lineHeight: 1.45 }}>
                  Foto akan otomatis diunggah ke penyimpanan cloud Supabase agar dapat dilihat oleh
                  semua pembeli.
                </p>
                <label
                  className="btn-outline small"
                  style={{ cursor: "pointer", display: "inline-flex" }}
                >
                  <Icon name="camera" size={15} />{" "}
                  {harvestPhotoPreview ? "Ganti Foto Panen" : "Pilih / Ambil Foto Panen"}
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setHarvestPhotoFile(file);
                        setHarvestPhotoName(file.name);
                        setHarvestPhotoPreview(URL.createObjectURL(file));
                        setPhotoError("");
                      }
                    }}
                  />
                </label>
              </div>
            </div>
            {photoError && (
              <p style={{ color: "#b91c1c", fontSize: 12.5, fontWeight: 700, marginBottom: 12 }}>
                ⚠️ {photoError}
              </p>
            )}
          </div>

          <label>
            Jenis komoditas
            <select
              value={commodity}
              onChange={(e) => {
                const next = e.target.value;
                setCommodity(next);
                setPriceInput(String(commodityInfo[next as keyof typeof commodityInfo].price));
              }}
            >
              {Object.keys(commodityInfo).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <div className="form-grid">
            <label>
              Varian / kualitas
              <input
                required
                value={variantInput}
                onChange={(e) => setVariantInput(e.target.value)}
                placeholder="Contoh: Beras Putih Premium"
              />
            </label>
            <label>
              Stok tersedia (kg)
              <input
                required
                type="number"
                min={1}
                value={stockInput}
                onChange={(e) => setStockInput(e.target.value)}
                placeholder="500"
              />
            </label>
          </div>
          <div className="form-grid">
            {perishable ? (
              <>
                <label>
                  Waktu petik
                  <input type="datetime-local" />
                </label>
                <label>
                  Batas masa simpan (hari)
                  <input type="number" placeholder="3" />
                </label>
              </>
            ) : (
              <>
                <label>
                  Kadar air (%)
                  <input type="number" step=".1" placeholder="14" />
                </label>
                <label>
                  Ukuran kemasan karung
                  <select>
                    <option>5 kg</option>
                    <option>10 kg</option>
                    <option>25 kg</option>
                    <option>50 kg</option>
                  </select>
                </label>
              </>
            )}
          </div>
          <div className="form-grid">
            <label>
              Harga jual per kg (Rp)
              <input
                required
                type="number"
                min={500}
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder="14800"
              />
            </label>
            <label>
              Lokasi panen
              <select value={locationInput} onChange={(e) => setLocationInput(e.target.value)}>
                {districtLocations.map((loc) => (
                  <option key={loc}>{loc}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Catatan panen &amp; jadwal kirim
            <textarea
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder="Ceritakan jadwal panen, metode tanam, dan kapasitas pasokan mingguan..."
            />
          </label>
          <label className="ads-check">
            <input type="checkbox" defaultChecked />
            <span>
              <b>
                {isFarmerPro
                  ? "Gratis Promosi Halaman Atas (Benefit Petani Pro ⭐)"
                  : "Promosikan di halaman atas"}
              </b>
              <small>
                {isFarmerPro
                  ? "Sudah termasuk dalam paket langganan Petani Pro Anda"
                  : "Opsional · atau otomatis aktif dengan Petani Pro"}
              </small>
            </span>
            <Badge tone="gold">{isFarmerPro ? "PRO" : "Ads"}</Badge>
          </label>
          <button className="btn-primary full" type="submit" disabled={isUploading}>
            {isUploading ? "Mengunggah Foto & Menyimpan..." : "Publikasikan ke Toko Saya"}{" "}
            <Icon name="arrow" />
          </button>
        </form>
      )}

      {farmerTab === "orders" && (
        <div className="farmer-layout">
          <section className="farmer-summary" style={{ width: "100%" }}>
            <div className="form-title">
              <span>01</span>
              <div>
                <SplitWordTitle text="Penawaran Kontrak & Harga Partai Besar (RFQ)" />
                <p>Vendor mengajukan pembelian rutin. Anda bebas menyetujui atau menolak.</p>
              </div>
            </div>
            {rfqsList.length === 0 ? (
              <div className="empty-state-card" style={{ padding: "24px 16px" }}>
                <b>Belum ada penawaran RFQ masuk</b>
                <p style={{ fontSize: 12.5, marginTop: 4 }}>
                  Penawaran pembelian partai besar dari vendor akan tampil di sini.
                </p>
              </div>
            ) : (
              rfqsList.map((r) => (
                <article key={r.id} className="incoming">
                  <div>
                    <span className="buyer-mark">{r.buyer.slice(0, 2)}</span>
                    <div>
                      <b>{r.buyer}</b>
                      <small>
                        {r.productName} ({r.variant}) · {fmt(r.qty)} kg · {r.schedule}
                      </small>
                    </div>
                    <Badge
                      tone={
                        r.status === "Diterima"
                          ? "green"
                          : r.status === "Ditolak"
                            ? "red"
                            : "amber"
                      }
                    >
                      {r.status}
                    </Badge>
                  </div>
                  <strong>
                    Tawaran: {rupiah(r.offeredPrice)}/kg (Total {rupiah(r.qty * r.offeredPrice)})
                  </strong>
                  {r.status === "Menunggu Respons" && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        className="btn-primary small"
                        onClick={() => onRespondRfq(r.id, "Diterima")}
                      >
                        Terima Penawaran
                      </button>
                      <button
                        className="btn-outline small"
                        onClick={() => onRespondRfq(r.id, "Ditolak")}
                      >
                        Tolak
                      </button>
                      <button
                        className="wa-btn small"
                        onClick={() =>
                          window.open(
                            `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                              `Horas, saya dari ${farmerDisplayName} ingin berdiskusi terkait penawaran ${r.id} (${r.productName} ${r.qty} kg).`,
                            )}`,
                            "_blank",
                          )
                        }
                      >
                        <Icon name="phone" size={14} /> Negosiasi WA
                      </button>
                    </div>
                  )}
                </article>
              ))
            )}
          </section>
        </div>
      )}

      {farmerTab === "inventory" && (
        <section>
          <div className="section-heading">
            <div>
              <span className="eyebrow">ETALASE TOKO PETANI</span>
              <SplitWordTitle text="Komoditas yang sedang tayang di toko Anda" />
            </div>
            <button className="btn-primary small" onClick={() => setFarmerTab("upload")}>
              + Tambah Panen
            </button>
          </div>
          {myProducts.length === 0 ? (
            <div className="empty-state-card">
              <h3>Etalase toko Anda masih kosong</h3>
              <p style={{ fontSize: 13, maxWidth: 420, margin: "6px auto 16px" }}>
                Unggah hasil panen pertama Anda beserta fotonya agar vendor B2B dapat langsung
                memesan.
              </p>
              <button className="btn-primary" onClick={() => setFarmerTab("upload")}>
                + Unggah Panen Sekarang
              </button>
            </div>
          ) : (
            <div className="product-grid">
              {myProducts.map((p, idx) => (
                <AnimatedCard key={p.id} index={idx}>
                  <article className="product-card">
                    <div className="product-image">
                      <img src={p.image} alt={p.name} loading="lazy" />
                      <div className="image-badges">
                        <Badge tone="green">
                          {isFarmerPro ? "Prioritas PRO ⭐" : "Tayang Aktif"}
                        </Badge>
                      </div>
                    </div>
                    <div className="product-content">
                      <div className="product-kicker">{p.name}</div>
                      <h3>{p.variant}</h3>
                      <div className="stock-line">
                        <span>Sisa stok</span>
                        <b>{fmt(p.stock)} kg</b>
                      </div>
                      <div className="price-row">
                        <div>
                          <span>Harga Anda</span>
                          <strong>{rupiah(p.price)}</strong>
                          <small>/kg</small>
                        </div>
                      </div>
                    </div>
                  </article>
                </AnimatedCard>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}

function OwnerView({
  revenue,
  orders,
  productsCount,
}: {
  revenue: number;
  orders: number;
  productsCount: number;
}) {
  const kpis = [
    ["Total Nilai Transaksi (GMV)", revenue, "Nilai panen terjual"],
    ["Komisi platform (3%)", revenue * 0.03, "Pendapatan transaksi"],
    ["Komoditas aktif tayang", productsCount, "Produk dari petani"],
    ["Pesanan tercatat", orders, "Transaksi aktif"],
  ];
  return (
    <main className="owner-page section-shell">
      <div className="owner-title">
        <div>
          <Badge tone="red">INTERNAL ADMIN COMMAND CENTER</Badge>
          <h1>
            Pertumbuhan yang terukur,
            <br />
            dampak yang terasa.
          </h1>
          <p>Halaman internal khusus pengelola TemuTani (tidak tampil di antarmuka publik).</p>
        </div>
        <div className="live-chip">
          <i /> Akses Admin Terproteksi
        </div>
      </div>
      <div className="kpi-grid">
        {kpis.map((k, i) => (
          <AnimatedCard key={String(k[0])} index={i}>
            <article>
              <div className={`kpi-icon kpi-${i}`}>
                <Icon name={i === 0 ? "card" : i === 1 ? "star" : i === 2 ? "map" : "shield"} />
              </div>
              <span>{k[0]}</span>
              <strong>{i < 2 ? rupiah(Number(k[1])) : fmt(Number(k[1]))}</strong>
              <p>{k[2]}</p>
            </article>
          </AnimatedCard>
        ))}
      </div>
    </main>
  );
}

function AdminLoginGate({
  onSuccess,
  onExit,
}: {
  onSuccess: () => void;
  onExit: () => void;
}) {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const handleAdminAuth = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode === "temutani2026" || passcode === "admin123") {
      onSuccess();
    } else {
      setError("Kode akses admin tidak valid.");
    }
  };
  return (
    <main className="auth-page" style={{ gridTemplateColumns: "1fr" }}>
      <section className="auth-form-side">
        <div className="auth-form-card">
          <div style={{ marginBottom: 20 }}>
            <Logo />
          </div>
          <div className="auth-heading">
            <span>PORTAL INTERNAL</span>
            <h2>Masuk ke Dashboard Admin</h2>
            <p>Akses terpisah ini hanya diperuntukkan bagi pengelola internal TemuTani.</p>
          </div>
          <form className="auth-email-form" onSubmit={handleAdminAuth} style={{ marginTop: 22 }}>
            <label>
              Email Administrator
              <input required type="email" defaultValue="admin@temutani.id" />
            </label>
            <label>
              Kode Akses Internal
              <input
                required
                type="password"
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  setError("");
                }}
                placeholder="Masukkan kode akses"
              />
            </label>
            {error && (
              <p style={{ color: "var(--red)", fontSize: 11, marginBottom: 12, fontWeight: 700 }}>
                {error}
              </p>
            )}
            <button className="btn-primary full" type="submit">
              Buka Dashboard Admin <Icon name="arrow" />
            </button>
          </form>
          <p className="auth-switch">
            Bukan pengelola internal?{" "}
            <button type="button" onClick={onExit}>
              Kembali ke portal Vendor &amp; Petani
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}

function AuthPage({
  onLogin,
  openGoogleModal,
  openForgotPassword,
  openInfo,
  selectedRole,
  setSelectedRole,
}: {
  onLogin: (
    role: PublicRole,
    email?: string,
    name?: string,
    farmerData?: FarmerVerificationData,
  ) => void;
  openGoogleModal: () => void;
  openForgotPassword: () => void;
  openInfo: (page: InfoPageKey) => void;
  selectedRole: PublicRole;
  setSelectedRole: (role: PublicRole) => void;
}) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [nik, setNik] = useState("");
  const [farmLocation, setFarmLocation] = useState("Laguboti, Toba");
  const [landAreaHa, setLandAreaHa] = useState("1.5");
  const [primaryCommodity, setPrimaryCommodity] = useState("Beras Toba");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (mode === "signup" && selectedRole === "farmer") {
      onLogin("farmer", email, name, {
        nik,
        farmGroupName: name,
        farmLocation,
        landAreaHa,
        primaryCommodity,
        verifiedAt: "Terverifikasi saat pendaftaran",
      });
    } else {
      onLogin(selectedRole, email, name);
    }
  };

  return (
    <main className={`auth-page auth-${mode}`}>
      <section className="auth-visual">
        <div className="auth-visual-overlay" />
        <div className="auth-brand">
          <Logo />
        </div>
        <div className="auth-message">
          <Badge tone="light">JALUR SINGKAT PANEN HEBAT</Badge>
          <h1>
            Horas! Jalur Singkat
            <br />
            <em>Panen Hebat.</em>
          </h1>
          <p>
            TemuTani adalah marketplace pertanian digital B2B yang menghubungkan petani dan
            supplier lokal Toba–Samosir langsung dengan pelaku usaha secara transparan.
          </p>
        </div>
      </section>
      <section className="auth-form-side">
        <div className="auth-mobile-logo">
          <Logo />
        </div>
        <div className="auth-form-card">
          <div className="auth-tabs">
            <button className={mode === "login" ? "active" : ""} onClick={() => setMode("login")}>
              Log in
            </button>
            <button className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>
              Sign up
            </button>
          </div>
          <div className="auth-heading">
            <span>TEMUTANI · SATU AKUN SATU PERAN</span>
            <h2>
              {mode === "login"
                ? "Masuk ke Akun Anda"
                : selectedRole === "farmer"
                  ? "Daftar Akun Petani / Pemasok"
                  : "Daftar Akun Vendor (Pembeli B2B)"}
            </h2>
            <p>
              {mode === "login"
                ? "Masuk menggunakan akun sesuai peran yang telah terdaftar."
                : "Setiap akun terikat pada satu peran utama demi keamanan transaksi."}
            </p>
            <div className="auth-about-box">
              <strong>Tentang TemuTani</strong>
              <p>
                Platform digital yang menghubungkan hasil panen petani lokal Toba–Samosir langsung
                dengan pelaku usaha kuliner &amp; perhotelan dengan harga adil.
              </p>
            </div>
          </div>

          <label className="auth-role">
            {mode === "login" ? "Jenis akun terdaftar" : "Pilih peran pendaftaran akun"}
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as PublicRole)}
            >
              <option value="vendor">Akun Vendor / Pembeli Bisnis (B2B)</option>
              <option value="farmer">Akun Petani / Kelompok Tani</option>
            </select>
          </label>

          {mode === "signup" && selectedRole === "farmer" && (
            <div className="farmer-req-box">
              <h4>Syarat Wajib Pendaftaran Akun Petani:</h4>
              <ul>
                <li>Identitas KTP (NIK 16 digit) pemilik lahan / ketua kelompok tani.</li>
                <li>Nama Kelompok Tani / Koperasi / Usaha Tani yang aktif.</li>
                <li>Lokasi kecamatan &amp; estimasi luas lahan garapan (Hektare).</li>
                <li>Jenis komoditas panen utama yang dibudidayakan.</li>
              </ul>
            </div>
          )}

          {mode === "login" && (
            <>
              <button type="button" className="google-button" onClick={openGoogleModal}>
                <span>G</span> Lanjutkan dengan Akun Google
              </button>
              <div className="auth-divider">
                <i />
                <span>atau dengan email</span>
                <i />
              </div>
            </>
          )}

          <form className="auth-email-form" onSubmit={submit}>
            {mode === "signup" && (
              <label>
                {selectedRole === "farmer"
                  ? "Nama Kelompok Tani / Usaha Tani"
                  : "Nama Usaha / Perusahaan Vendor"}
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    selectedRole === "farmer"
                      ? "Contoh: Kelompok Tani Sitorus"
                      : "Contoh: CV. Toba Pangan / Hotel Toba"
                  }
                />
              </label>
            )}

            {mode === "signup" && selectedRole === "farmer" && (
              <>
                <label>
                  NIK KTP Pemilik / Ketua Kelompok Tani (16 Digit)
                  <input
                    required
                    minLength={16}
                    maxLength={16}
                    value={nik}
                    onChange={(e) => setNik(e.target.value.replace(/\D/g, ""))}
                    placeholder="Contoh: 1212011205850004"
                  />
                </label>
                <div className="form-grid">
                  <label>
                    Lokasi Lahan / Kecamatan
                    <select
                      value={farmLocation}
                      onChange={(e) => setFarmLocation(e.target.value)}
                    >
                      {districtLocations.map((loc) => (
                        <option key={loc}>{loc}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Luas Lahan (Hektare)
                    <input
                      required
                      type="number"
                      step="0.1"
                      min="0.1"
                      value={landAreaHa}
                      onChange={(e) => setLandAreaHa(e.target.value)}
                      placeholder="1.5"
                    />
                  </label>
                </div>
                <label>
                  Komoditas Panen Utama
                  <select
                    value={primaryCommodity}
                    onChange={(e) => setPrimaryCommodity(e.target.value)}
                  >
                    {Object.keys(commodityInfo).map((comm) => (
                      <option key={comm}>{comm}</option>
                    ))}
                  </select>
                </label>
              </>
            )}

            <label>
              Alamat email
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
              />
            </label>
            <label>
              Kata sandi
              <input required type="password" placeholder="Minimal 8 karakter" />
            </label>
            {mode === "signup" && (
              <label className="auth-consent">
                <input required type="checkbox" />
                <span>
                  Saya menyetujui{" "}
                  <button type="button" onClick={() => openInfo("terms")}>
                    Syarat &amp; Ketentuan
                  </button>{" "}
                  dan{" "}
                  <button type="button" onClick={() => openInfo("privacy")}>
                    Kebijakan Privasi
                  </button>
                  .
                </span>
              </label>
            )}
            {mode === "login" && (
              <button type="button" className="forgot-link" onClick={openForgotPassword}>
                Lupa kata sandi?
              </button>
            )}
            <button className="btn-primary full" type="submit">
              {mode === "login"
                ? "Masuk ke TemuTani"
                : selectedRole === "farmer"
                  ? "Verifikasi & Buat Akun Petani"
                  : "Buat Akun Vendor"}
              <Icon name="arrow" />
            </button>
          </form>
          <p className="auth-switch">
            {mode === "login" ? "Belum punya akun?" : "Sudah memiliki akun?"}{" "}
            <button onClick={() => setMode(mode === "login" ? "signup" : "login")}>
              {mode === "login" ? "Daftar sekarang" : "Masuk"}
            </button>
          </p>
        </div>
        <nav className="auth-legal">
          <button onClick={() => openInfo("about")}>About Us</button>
          <button onClick={() => openInfo("contact")}>Contact Us</button>
          <button onClick={() => openInfo("privacy")}>Privacy Policy</button>
          <button onClick={() => openInfo("terms")}>Terms &amp; Conditions</button>
          <button onClick={() => openInfo("payment")}>How to Pay</button>
        </nav>
      </section>
    </main>
  );
}

function InfoPage({ page, back }: { page: InfoPageKey; back: () => void }) {
  const content = {
    about: {
      eyebrow: "TENTANG TEMUTANI",
      title: "Rantai pasok lebih singkat, nilai yang lebih adil.",
      intro:
        "TemuTani mempertemukan hasil bumi Toba–Samosir langsung dengan pembeli bisnis (B2B) melalui perdagangan yang transparan, terverifikasi, dan berakar pada komunitas.",
      sections: [
        [
          "Misi kami",
          "Mengurangi jarak antara petani dan pasar B2B, mempercepat penyerapan panen, serta membantu bisnis memperoleh pasokan lokal berkualitas.",
        ],
        [
          "Wilayah layanan",
          "Kabupaten Toba dan Kabupaten Samosir, meliputi Balige, Laguboti, Porsea, Lumban Julu, Pangururan, Simanindo, dan Onan Runggu.",
        ],
        [
          "Nilai yang dijaga",
          "Kejujuran data panen, pembayaran transparan, kualitas terukur, penghormatan terhadap petani, dan kebanggaan budaya Batak Toba.",
        ],
      ],
    },
    contact: {
      eyebrow: "HUBUNGI KAMI",
      title: "Kami siap membantu ekosistem TemuTani.",
      intro:
        "Hubungi tim untuk bantuan transaksi, verifikasi akun, kemitraan, atau koordinasi logistik.",
      sections: [
        ["WhatsApp Admin", "+62 821-1709-7261 · Senin–Sabtu, 08.00–18.00 WIB"],
        ["Email", "admin@temutani.id"],
        ["Area layanan", "Balige, Kabupaten Toba & Pangururan, Kabupaten Samosir, Sumatera Utara."],
      ],
    },
    privacy: {
      eyebrow: "KEBIJAKAN PRIVASI",
      title: "Data Anda dipakai secara terbatas dan bertanggung jawab.",
      intro: "Ringkasan kebijakan privasi TemuTani untuk akun vendor B2B dan petani.",
      sections: [
        [
          "Data yang dikumpulkan",
          "Nama usaha, kontak, alamat, peran akun, data verifikasi petani (NIK & luas lahan), transaksi, serta informasi panen.",
        ],
        [
          "Perlindungan identitas",
          "NIK tidak ditampilkan penuh pada profil publik. Digit tengah otomatis disamarkan dan hanya pemilik akun serta petugas berwenang yang dapat mengakses data lengkap.",
        ],
      ],
    },
    terms: {
      eyebrow: "SYARAT & KETENTUAN",
      title: "Aturan yang menjaga transaksi tetap adil.",
      intro:
        "Dengan menggunakan TemuTani, pengguna menyetujui ketentuan akun, katalog, pembayaran, dan penyelesaian transaksi berikut.",
      sections: [
        [
          "Paket Langganan Pro (Vendor & Petani)",
          "Pengguna dapat mengaktifkan paket Vendor Pro atau Petani Pro melalui transfer bebas metode ke tujuan DANA/GoPay 082117097261 dengan aktivasi otomatis setelah nominal dan bukti transfer terverifikasi.",
        ],
        [
          "Katalog dan kualitas",
          "Petani bertanggung jawab atas ketepatan foto, stok, harga, jadwal panen, spesifikasi, dan kondisi komoditas.",
        ],
      ],
    },
    payment: {
      eyebrow: "CARA PEMBAYARAN",
      title: "Bayar dengan aman dalam beberapa langkah.",
      intro:
        "TemuTani mendukung metode pembayaran fleksibel untuk transaksi komoditas maupun aktivasi Akun Pro.",
      sections: [
        [
          "1. Pembayaran Komoditas B2B",
          "Gunakan Virtual Account / M-Banking BCA, Mandiri, BNI, BRI, BSI, CIMB Niaga, Bank Sumut, QRIS, atau E-Wallet.",
        ],
        [
          "2. Upgrade Akun Pro Otomatis (Vendor & Petani)",
          "Bebas transfer dari bank atau e-wallet mana saja ke tujuan DANA / GoPay 082117097261 sesuai nominal kode unik dan unggah bukti transfer untuk aktivasi instan.",
        ],
      ],
    },
  }[page];
  return (
    <div className="info-page">
      <header className="info-header">
        <Logo />
        <button className="btn-outline" onClick={back}>
          Kembali <Icon name="arrow" />
        </button>
      </header>
      <main className="info-content section-shell">
        <div className="info-hero">
          <span className="eyebrow">{content.eyebrow}</span>
          <SplitWordTitle as="h1" text={content.title} />
          <p>{content.intro}</p>
        </div>
        <div className="info-sections">
          {content.sections.map(([title, body], index) => (
            <article key={title}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h2>{title}</h2>
                <p>{body}</p>
              </div>
            </article>
          ))}
        </div>
      </main>
      <div className="gorga-info-band" />
    </div>
  );
}

function Footer({ openInfo }: { openInfo: (page: InfoPageKey) => void }) {
  return (
    <footer>
      <div className="gorga-trim" />
      <div className="footer-inner section-shell">
        <div>
          <Logo />
          <p>
            Mempertemukan hasil bumi terbaik dengan bisnis yang menghargai kualitas dan kerja keras
            petani.
          </p>
        </div>
        <div>
          <h4>Jelajahi</h4>
          <a>Pasar komoditas</a>
          <a>Direktori toko</a>
          <button onClick={() => openInfo("about")}>About Us</button>
          <button onClick={() => openInfo("contact")}>Contact Us</button>
        </div>
        <div>
          <h4>Bantuan</h4>
          <button onClick={() => openInfo("payment")}>How to Pay</button>
          <button onClick={() => openInfo("privacy")}>Privacy Policy</button>
          <button onClick={() => openInfo("terms")}>Terms &amp; Conditions</button>
        </div>
        <div className="footer-contact">
          <h4>Hubungi kami</h4>
          <a href={`https://wa.me/${ADMIN_WHATSAPP_NUMBER}`} target="_blank" rel="noreferrer">
            <Icon name="phone" size={17} /> +62 821-1709-7261
          </a>
          <a href="mailto:admin@temutani.id">admin@temutani.id</a>
          <Badge tone="light">Toba &amp; Samosir, Sumatera Utara</Badge>
        </div>
      </div>
      <div className="footer-bottom section-shell">
        <span>© 2026 TemuTani. Dibangun dari tanah Batak.</span>
        <span>Jalur Singkat Panen Hebat</span>
      </div>
    </footer>
  );
}

function AppModals({
  modal,
  close,
  selected,
  setSelected,
  selectedAccount,
  products,
  open,
  addOrder,
  onSubmitRfq,
  role,
  loggedIn,
  setLoggedIn,
  onGoogleLoginSuccess,
  userName,
  userEmail,
  profilePhoto,
  setProfilePhoto,
  onResetDemoData,
  proTargetRole,
  setProTargetRole,
  isVendorPro,
  isFarmerPro,
  onActivateProAccount,
}: {
  modal: Modal;
  close: () => void;
  selected: Product | null;
  setSelected: (p: Product) => void;
  selectedAccount: AccountProfile | null;
  products: Product[];
  open: (m: Modal) => void;
  addOrder: (v: number, label?: string, orderId?: string) => Promise<void>;
  onSubmitRfq: (rfq: RfqItem) => Promise<void>;
  role: Role;
  loggedIn: boolean;
  setLoggedIn: (value: boolean) => void;
  onGoogleLoginSuccess: (email: string, name: string) => void;
  userName: string;
  userEmail: string;
  profilePhoto?: string;
  setProfilePhoto: (url: string) => void;
  onResetDemoData: () => void;
  proTargetRole: ProTargetRole;
  setProTargetRole: (target: ProTargetRole) => void;
  isVendorPro: boolean;
  isFarmerPro: boolean;
  onActivateProAccount: (
    target: ProTargetRole,
    exactAmountPaid: number,
    senderMethod: string,
  ) => Promise<void>;
}) {
  const [qty, setQty] = useState(100);
  const [pay, setPay] = useState("BCA Virtual Account");
  const [payTab, setPayTab] = useState("Virtual Account / M-Banking");
  const [reviewRating, setReviewRating] = useState(5);
  const [customGoogleEmail, setCustomGoogleEmail] = useState("");
  const [customGoogleName, setCustomGoogleName] = useState("");
  const [orderRefCode, setOrderRefCode] = useState("TT-240590");

  const [proUniqueCode] = useState<number>(() => Math.floor(112 + Math.random() * 876));
  const [proSenderMethod, setProSenderMethod] = useState("Transfer Bank (BRI / Mandiri / BCA / BNI)");
  const [proTargetWallet, setProTargetWallet] = useState<"DANA" | "GoPay">("DANA");
  const [proNominalInput, setProNominalInput] = useState("");
  const [proProofFile, setProProofFile] = useState<File | null>(null);
  const [proProofPreview, setProProofPreview] = useState<string>("");
  const [proProofName, setProProofName] = useState<string>("");
  const [proCopied, setProCopied] = useState(false);
  const [proAmountCopied, setProAmountCopied] = useState(false);
  const [proVerifyError, setProVerifyError] = useState("");
  const [proVerifying, setProVerifying] = useState(false);
  const [proUpgradedSuccess, setProUpgradedSuccess] = useState(false);

  const [rfqQty, setRfqQty] = useState(500);
  const [rfqPrice, setRfqPrice] = useState(0);
  const [rfqSchedule, setRfqSchedule] = useState("Kontrak Mingguan (4x/bln)");
  const [rfqSent, setRfqSent] = useState(false);

  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackSent, setFeedbackSent] = useState(false);

  const [forgotStep, setForgotStep] = useState<"request" | "verify" | "done">("request");
  const [recoveryTarget, setRecoveryTarget] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState("");
  const [forgotError, setForgotError] = useState("");

  const roleNames: Record<Role, string> = {
    vendor: userName || "Akun Vendor",
    farmer: userName || "Toko Petani",
    owner: "Admin TemuTani",
  };
  const paymentGroups: Record<string, string[]> = {
    "Virtual Account / M-Banking": [
      "BCA Virtual Account",
      "Mandiri / Livin'",
      "BNI Mobile Banking",
      "BRI BRIVA / BRImo",
      "BSI Mobile",
      "CIMB Niaga OCTO",
      "Bank Sumut Mobile",
    ],
    QRIS: ["QRIS Nasional · Semua aplikasi bank & e-wallet"],
    "E-Wallet": ["GoPay", "OVO", "DANA", "ShopeePay", "LinkAja"],
  };

  if (!modal) return null;

  if (modal === "pro") {
    const isCurrentTargetActive = proTargetRole === "vendor" ? isVendorPro : isFarmerPro;
    const basePrice = proTargetRole === "vendor" ? 89000 : 49000;
    const exactTotal = basePrice + proUniqueCode;

    const benefitsList =
      proTargetRole === "vendor"
        ? [
            "Bebas biaya admin transaksi (hemat 3% setiap order)",
            "Akses prioritas panen baru sebelum publik",
            "Volume Matching lintas kelompok tani tanpa batas",
            "Laporan rekap pembelian & kontrak bulanan",
          ]
        : [
            "Lencana Toko Petani PRO Terverifikasi di katalog",
            "Produk panen otomatis dipromosikan di halaman atas",
            "Unggah katalog komoditas tanpa batas kuota",
            "Prioritas masuk daftar negosiasi kontrak B2B (RFQ)",
          ];

    return (
      <ModalShell close={close}>
        <div className="pro-role-switcher">
          <button
            type="button"
            className={proTargetRole === "vendor" ? "active" : ""}
            onClick={() => setProTargetRole("vendor")}
          >
            🏢 Paket Vendor Pro
          </button>
          <button
            type="button"
            className={proTargetRole === "farmer" ? "active" : ""}
            onClick={() => setProTargetRole("farmer")}
          >
            🌾 Paket Petani Pro
          </button>
        </div>

        <div className="pro-hero">
          <Icon name="star" size={30} />
          <Badge tone="gold">
            {proTargetRole === "vendor" ? "VENDOR PRO (PEMBELI B2B)" : "PETANI PRO (TOKO PEMASOK)"}
          </Badge>
          <h2>
            {proTargetRole === "vendor"
              ? "Belanja bisnis, lebih hemat & prioritas."
              : "Jual panen lebih cepat, tampil paling atas."}
          </h2>
          <div className="pro-price">
            <strong>{rupiah(basePrice)}</strong>
            <span>/bulan</span>
          </div>
          <p>
            {proTargetRole === "vendor"
              ? "Khusus hotel, restoran, katering & distributor Toba–Samosir."
              : "Khusus petani, kelompok tani, & koperasi lokal Toba–Samosir."}
          </p>
        </div>

        <div className="benefits">
          {benefitsList.map((x) => (
            <div key={x}>
              <Icon name="check" />
              <span>{x}</span>
            </div>
          ))}
        </div>

        {isCurrentTargetActive ? (
          <div className="privacy-notice-pill" style={{ justifyContent: "center", fontWeight: 700 }}>
            <Icon name="check" /> Status {proTargetRole === "vendor" ? "Vendor PRO" : "Petani PRO"}{" "}
            Anda sudah AKTIF!
          </div>
        ) : (
          <button
            className="btn-primary full"
            onClick={() => {
              setProNominalInput(String(exactTotal));
              setProProofFile(null);
              setProProofPreview("");
              setProProofName("");
              setProVerifyError("");
              setProUpgradedSuccess(false);
              open("proPayment");
            }}
          >
            Lanjut Pembayaran &amp; Aktivasi Otomatis <Icon name="arrow" />
          </button>
        )}
      </ModalShell>
    );
  }

  if (modal === "proPayment") {
    const basePrice = proTargetRole === "vendor" ? 89000 : 49000;
    const exactTotal = basePrice + proUniqueCode;

    const handleCopyNumber = () => {
      navigator.clipboard?.writeText(ADMIN_EWALLET_NUMBER);
      setProCopied(true);
      setTimeout(() => setProCopied(false), 2500);
    };

    const handleCopyAmount = () => {
      navigator.clipboard?.writeText(String(exactTotal));
      setProAmountCopied(true);
      setTimeout(() => setProAmountCopied(false), 2500);
    };

    const handleInstantAutoUpgrade = async (e: React.FormEvent) => {
      e.preventDefault();
      const cleanedNominal = Number(proNominalInput.replace(/\D/g, ""));
      if (cleanedNominal !== exactTotal) {
        setProVerifyError(
          `Nominal transfer harus tepat ${rupiah(exactTotal)} (termasuk kode unik ${proUniqueCode}) agar sistem dapat memverifikasi otomatis.`,
        );
        return;
      }
      if (!proProofPreview && !proProofFile) {
        setProVerifyError(
          "Silakan unggah foto / screenshot bukti transfer terlebih dahulu untuk aktivasi otomatis.",
        );
        return;
      }

      setProVerifyError("");
      setProVerifying(true);
      if (proProofFile) {
        await uploadMediaFile(proProofFile, "bukti-pro");
      }
      await onActivateProAccount(
        proTargetRole,
        exactTotal,
        `${proSenderMethod} → ${proTargetWallet}`,
      );
      setProVerifying(false);
      setProUpgradedSuccess(true);
    };

    return (
      <ModalShell close={close} wide>
        {proUpgradedSuccess ? (
          <div className="success-modal">
            <div className="success-icon">
              <Icon name="check" size={40} />
            </div>
            <Badge tone="green">VERIFIKASI OTOMATIS BERHASIL</Badge>
            <h2>
              Selamat! Akun {proTargetRole === "vendor" ? "Vendor PRO" : "Petani PRO"} Langsung Aktif 🎉
            </h2>
            <p>
              Transfer sebesar <b>{rupiah(exactTotal)}</b> ke{" "}
              <b>
                {proTargetWallet} ({ADMIN_EWALLET_NUMBER})
              </b>{" "}
              dan bukti transfer Anda telah tervalidasi dan tersimpan ke database.
            </p>
            <div className="success-ref">
              <span>Status Keanggotaan Saat Ini</span>
              <b>{proTargetRole === "vendor" ? "VENDOR PRO AKTIF ⭐" : "PETANI PRO AKTIF ⭐"}</b>
            </div>
            <button
              className="btn-primary full"
              onClick={() => {
                setProUpgradedSuccess(false);
                close();
              }}
            >
              Mulai Gunakan Fitur Pro Sekarang <Icon name="arrow" />
            </button>
          </div>
        ) : (
          <>
            <div className="modal-title">
              <Badge tone="gold">AKTIVASI OTOMATIS INSTAN</Badge>
              <h2>Pembayaran {proTargetRole === "vendor" ? "Vendor Pro" : "Petani Pro"}</h2>
              <p>
                Metode transfer pengirim <b>bebas dari bank atau e-wallet mana saja</b>, dengan
                tujuan ke E-Wallet resmi pengelola TemuTani.
              </p>
            </div>

            <div className="ewallet-transfer-card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <Badge tone="green">TUJUAN TRANSFER RESMI</Badge>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="copy-pill-btn"
                    style={{
                      background: proTargetWallet === "DANA" ? "#008CEB" : "#e2e8f0",
                      color: proTargetWallet === "DANA" ? "#fff" : "#334155",
                    }}
                    onClick={() => setProTargetWallet("DANA")}
                  >
                    DANA
                  </button>
                  <button
                    type="button"
                    className="copy-pill-btn"
                    style={{
                      background: proTargetWallet === "GoPay" ? "#00AED6" : "#e2e8f0",
                      color: proTargetWallet === "GoPay" ? "#fff" : "#334155",
                    }}
                    onClick={() => setProTargetWallet("GoPay")}
                  >
                    GoPay
                  </button>
                </div>
              </div>

              <div className="ewallet-number-box">
                <div>
                  <small style={{ display: "block", color: "#475569", fontSize: 11.5 }}>
                    Nomor E-Wallet Tujuan ({proTargetWallet}) · a.n. Admin TemuTani
                  </small>
                  <strong>{ADMIN_EWALLET_NUMBER}</strong>
                </div>
                <button
                  type="button"
                  className={`copy-pill-btn ${proCopied ? "copied" : ""}`}
                  onClick={handleCopyNumber}
                >
                  {proCopied ? "✓ Tersalin" : "Salin Nomor"}
                </button>
              </div>

              <div
                className="ewallet-number-box"
                style={{ background: "#fffbeb", borderColor: "#f59e0b" }}
              >
                <div>
                  <small style={{ display: "block", color: "#92400e", fontSize: 11.5 }}>
                    Total Transfer Tepat (Paket {rupiah(basePrice)} + Kode Unik {proUniqueCode})
                  </small>
                  <strong style={{ color: "#b45309" }}>{rupiah(exactTotal)}</strong>
                </div>
                <button
                  type="button"
                  className={`copy-pill-btn ${proAmountCopied ? "copied" : ""}`}
                  style={{ background: "#b45309" }}
                  onClick={handleCopyAmount}
                >
                  {proAmountCopied ? "✓ Tersalin" : "Salin Nominal"}
                </button>
              </div>

              <small style={{ display: "block", color: "#334155", fontSize: 12, lineHeight: 1.45 }}>
                • Transfer tepat hingga 3 digit terakhir (<b>{rupiah(exactTotal)}</b>) dari
                bank/e-wallet apa saja ke <b>{proTargetWallet} {ADMIN_EWALLET_NUMBER}</b> agar akun
                langsung ter-upgrade otomatis.
              </small>
            </div>

            <form onSubmit={handleInstantAutoUpgrade}>
              <div className="form-grid">
                <label>
                  Metode / Aplikasi Pengirim Anda (Bebas)
                  <select
                    value={proSenderMethod}
                    onChange={(e) => setProSenderMethod(e.target.value)}
                  >
                    <option>Transfer Bank (BRI / Mandiri / BCA / BNI)</option>
                    <option>Bank Sumut / Bank Daerah</option>
                    <option>DANA</option>
                    <option>GoPay</option>
                    <option>OVO / ShopeePay / LinkAja</option>
                    <option>QRIS / Mobile Banking Lainnya</option>
                  </select>
                </label>

                <label>
                  Nominal yang Sudah Ditransfer (Rp)
                  <input
                    required
                    type="number"
                    value={proNominalInput}
                    onChange={(e) => {
                      setProNominalInput(e.target.value);
                      setProVerifyError("");
                    }}
                    placeholder={String(exactTotal)}
                  />
                </label>
              </div>

              <div className="qc-upload-box" style={{ marginBottom: 14 }}>
                <div style={{ flex: 1 }}>
                  <b style={{ fontSize: 13, display: "block", color: "#1f5124" }}>
                    Unggah Bukti Transfer (Wajib untuk Aktivasi Otomatis)
                  </b>
                  <small style={{ color: "#475569", fontSize: 12 }}>
                    {proProofName
                      ? `File terlampir: ${proProofName}`
                      : "Pilih screenshot / foto struk transfer berhasil ke 082117097261"}
                  </small>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {proProofPreview && (
                    <img src={proProofPreview} alt="Bukti transfer" className="qc-thumb" />
                  )}
                  <label className="btn-outline small" style={{ cursor: "pointer" }}>
                    <Icon name="camera" size={14} /> {proProofPreview ? "Ganti Bukti" : "Upload Bukti"}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setProProofFile(file);
                          setProProofName(file.name);
                          setProProofPreview(URL.createObjectURL(file));
                          setProVerifyError("");
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              {proVerifyError && (
                <p style={{ color: "#b91c1c", fontSize: 12.5, fontWeight: 700, marginBottom: 12 }}>
                  ⚠️ {proVerifyError}
                </p>
              )}

              <button className="btn-primary full" type="submit" disabled={proVerifying}>
                {proVerifying
                  ? "Memverifikasi & Menyimpan Bukti..."
                  : "Verifikasi Bukti & Aktifkan Akun Pro Otomatis"}{" "}
                <Icon name="check" />
              </button>
              <button type="button" className="btn-text full" onClick={() => open("pro")}>
                ← Kembali pilih paket
              </button>
            </form>
          </>
        )}
      </ModalShell>
    );
  }

  if (modal === "seller" && selectedAccount) {
    const storeProducts = products.filter((p) => p.farmer === selectedAccount.name);
    return (
      <ModalShell close={close} wide>
        <div className="seller-profile-head">
          <span className="seller-profile-avatar">
            {selectedAccount.name
              .split(" ")
              .map((part) => part[0])
              .join("")
              .slice(0, 2)}
          </span>
          <div>
            <div>
              <Badge tone="gold">
                <Icon name="star" size={13} /> {selectedAccount.role} Mitra
              </Badge>
              {selectedAccount.verified && (
                <Badge tone="green">
                  <Icon name="shield" size={13} /> Toko Terverifikasi
                </Badge>
              )}
            </div>
            <h2>{selectedAccount.name}</h2>
            <p>{selectedAccount.location}</p>
          </div>
          <button
            className="wa-btn"
            onClick={() =>
              window.open(
                `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                  `Horas TemuTani! Saya tertarik dengan komoditas dari toko ${selectedAccount.name}.`,
                )}`,
                "_blank",
              )
            }
          >
            <Icon name="phone" /> Chat Toko via WA
          </button>
        </div>

        <div className="seller-profile-grid">
          <div className="seller-profile-stats">
            <div>
              <strong>{selectedAccount.rating} ★</strong>
              <span>Penilaian Toko</span>
            </div>
            <div>
              <strong>{selectedAccount.chatPerformance.split(" ")[0]}</strong>
              <span>Performa chat</span>
            </div>
            <div>
              <strong>{storeProducts.length}</strong>
              <span>Komoditas diupload</span>
            </div>
            <div>
              <strong>{selectedAccount.joined}</strong>
              <span>Status</span>
            </div>
          </div>
          <section className="seller-description">
            <h3>Profil &amp; Legalitas Toko</h3>
            <p>{selectedAccount.description}</p>
            <div className="seller-info-row">
              <span>NIB / Registrasi</span>
              <b>{selectedAccount.nib}</b>
            </div>
            <div className="seller-info-row">
              <span>Tautan toko</span>
              <b>{selectedAccount.storeLink}</b>
            </div>
          </section>
        </div>

        <div className="seller-products-section">
          <div>
            <Badge tone="sage">ETALASE KOMODITAS TOKO</Badge>
            <h3 style={{ margin: "4px 0 0" }}>
              Daftar Komoditas yang Diupload ({storeProducts.length} Produk)
            </h3>
          </div>

          <div className="seller-product-grid">
            {storeProducts.map((item) => (
              <div key={item.id} className="seller-product-item">
                <img src={item.image} alt={item.name} loading="lazy" />
                <div className="seller-product-item-body">
                  <small style={{ color: "#2d5233", fontWeight: 700 }}>{item.name}</small>
                  <b style={{ fontSize: 13.5 }}>{item.variant}</b>
                  <span style={{ fontSize: 12, color: "#555" }}>
                    Stok: <b>{fmt(item.stock)} kg</b>
                  </span>
                  <strong style={{ color: "#1f5124", fontSize: 14, marginTop: 2 }}>
                    {rupiah(item.price)}/kg
                  </strong>
                  <button
                    className="btn-primary small"
                    style={{ marginTop: 6 }}
                    onClick={() => {
                      setSelected(item);
                      open("productDetail");
                    }}
                  >
                    Lihat &amp; Pesan
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </ModalShell>
    );
  }

  if (modal === "productDetail" && selected) {
    const info = commodityInfo[selected.name as keyof typeof commodityInfo];
    const middlemanEstimate = info ? info.middlemanPrice : Math.round(selected.price * 0.8);
    const farmerExtraGain = selected.price - middlemanEstimate;
    const tanyaWaText = encodeURIComponent(
      `Horas TemuTani! Saya dari ${roleNames[role]} ingin menanyakan ketersediaan stok:\n` +
        `• Komoditas: ${selected.name} (${selected.variant})\n` +
        `• Toko Petani: ${selected.farmer} (${selected.location})\n` +
        `• Harga Katalog: ${rupiah(selected.price)}/kg`,
    );

    return (
      <ModalShell close={close} wide>
        <div className="checkout-head">
          <img src={selected.image} alt={selected.name} />
          <div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
              <Badge tone="sage">{selected.name}</Badge>
              {selected.verified && <Badge tone="green">Toko Terverifikasi</Badge>}
            </div>
            <h2>{selected.variant}</h2>
            <p>
              {selected.farmer} · {selected.location} · ★ {selected.rating}
            </p>
          </div>
        </div>

        <div className="price-compare-card">
          <b style={{ fontSize: 13, color: "#2d4a2f" }}>
            Transparansi Harga Adil (Perbandingan Rantai Pasok)
          </b>
          <div className="price-compare-grid">
            <div className="price-compare-item">
              <small style={{ color: "#6b7280", display: "block" }}>
                Estimasi Harga Tengkulak
              </small>
              <strong style={{ fontSize: 15, color: "#4b5563" }}>
                {rupiah(middlemanEstimate)}/kg
              </strong>
            </div>
            <div className="price-compare-item highlight">
              <small style={{ color: "#2d4a2f", display: "block" }}>
                Harga Langsung TemuTani
              </small>
              <strong style={{ fontSize: 16, color: "#1f5124" }}>
                {rupiah(selected.price)}/kg (+{rupiah(farmerExtraGain)} ke petani)
              </strong>
            </div>
          </div>
        </div>

        <div className="checkout-grid">
          <div>
            <h3>Spesifikasi &amp; Kapasitas Panen</h3>
            <div className="specs" style={{ marginBottom: 12 }}>
              {selected.specs.map((s) => (
                <span key={s}>{s}</span>
              ))}
              <span>Stok siap: {fmt(selected.stock)} kg</span>
            </div>
            <p style={{ fontSize: 13.5, lineHeight: 1.55, color: "#444" }}>
              {selected.notes ||
                "Dipanen segar dari lahan mitra TemuTani dengan pemeriksaan kadar air dan kualitas sebelum dikirim."}
            </p>
          </div>
          <div className="payment-summary">
            <h3>Opsi Transaksi B2B</h3>
            <p style={{ fontSize: 12.5, color: "#555", marginBottom: 10 }}>
              Pilih beli langsung sesuai harga katalog atau ajukan kontrak harga partai besar.
            </p>
            <button
              className="btn-primary full"
              onClick={() => open("checkout")}
              style={{ marginBottom: 8 }}
            >
              Beli Langsung ({rupiah(selected.price)}/kg) <Icon name="arrow" />
            </button>
            <button
              className="btn-outline full"
              onClick={() => {
                setRfqPrice(Math.max(1000, selected.price - 500));
                setRfqSent(false);
                open("rfq");
              }}
              style={{ marginBottom: 8 }}
            >
              Ajukan Penawaran / Kontrak (RFQ)
            </button>
            <button
              className="wa-btn full"
              onClick={() =>
                window.open(`https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${tanyaWaText}`, "_blank")
              }
            >
              <Icon name="phone" size={16} /> Tanya Stok via WhatsApp
            </button>
          </div>
        </div>
      </ModalShell>
    );
  }

  if (modal === "rfq" && selected) {
    return (
      <ModalShell close={close}>
        <div className="modal-title">
          <Badge tone="amber">NEGOSIASI PARTAI BESAR (RFQ)</Badge>
          <h2>Ajukan Penawaran Kontrak</h2>
          <p>
            {selected.name} ({selected.variant}) · {selected.farmer}
          </p>
        </div>

        {rfqSent ? (
          <div className="success-modal">
            <div className="success-icon">
              <Icon name="check" size={38} />
            </div>
            <Badge tone="green">PENAWARAN TERKIRIM</Badge>
            <h3>Menunggu Persetujuan Petani</h3>
            <p>
              Penawaran Anda telah masuk ke toko <b>{selected.farmer}</b>. Anda dapat memantau
              statusnya di menu <b>Pengantaran</b>.
            </p>
            <button className="btn-primary full" onClick={close}>
              Selesai
            </button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSubmitRfq({
                id: `RFQ-${Math.floor(100 + Math.random() * 899)}`,
                buyer: roleNames[role],
                productName: selected.name,
                variant: selected.variant,
                qty: rfqQty,
                offeredPrice: rfqPrice || selected.price - 500,
                originalPrice: selected.price,
                schedule: rfqSchedule,
                status: "Menunggu Respons",
              });
              setRfqSent(true);
            }}
          >
            <label>
              Target Kebutuhan (kg)
              <input
                required
                type="number"
                min={50}
                value={rfqQty}
                onChange={(e) => setRfqQty(Number(e.target.value) || 50)}
              />
            </label>
            <label>
              Harga Penawaran Anda per kg (Harga normal: {rupiah(selected.price)}/kg)
              <input
                required
                type="number"
                min={1000}
                value={rfqPrice}
                onChange={(e) => setRfqPrice(Number(e.target.value) || 0)}
              />
            </label>
            <label>
              Frekuensi Pengiriman
              <select value={rfqSchedule} onChange={(e) => setRfqSchedule(e.target.value)}>
                <option>Sekali Beli (Partai Besar)</option>
                <option>Kontrak Mingguan (4x/bln)</option>
                <option>Kontrak 2 Mingguan (2x/bln)</option>
                <option>Kontrak Bulanan</option>
              </select>
            </label>
            <div className="privacy-notice-pill">
              <Icon name="card" size={17} />
              <span>
                Estimasi total kontrak: <b>{rupiah(rfqQty * rfqPrice)}</b> per pengiriman.
              </span>
            </div>
            <button className="btn-primary full" type="submit">
              Kirim Penawaran ke Toko Petani <Icon name="arrow" />
            </button>
          </form>
        )}
      </ModalShell>
    );
  }

  if (modal === "feedback") {
    return (
      <ModalShell close={close}>
        <div className="modal-title">
          <Badge tone="sage">MASUKAN PENGGUNA TEMUTANI</Badge>
          <h2>Beri Masukan Layanan</h2>
          <p>
            Punya saran fitur atau kendala saat menggunakan TemuTani? Tulis catatan Anda di bawah
            ini.
          </p>
        </div>
        {feedbackSent ? (
          <div className="success-modal">
            <div className="success-icon">
              <Icon name="check" size={38} />
            </div>
            <h3>Terima Kasih atas Masukannya!</h3>
            <p>Catatan Anda membantu tim TemuTani menyempurnakan layanan untuk petani &amp; UMKM.</p>
            <button
              className="btn-primary full"
              onClick={() => {
                setFeedbackSent(false);
                setFeedbackText("");
                close();
              }}
            >
              Tutup
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!feedbackText.trim()) return;
              setFeedbackSent(true);
            }}
          >
            <label>
              Catatan / Saran Perbaikan
              <textarea
                required
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Contoh: Fitur unggah foto panen sangat memudahkan..."
              />
            </label>
            <button className="btn-primary full" type="submit">
              Kirim Masukan <Icon name="arrow" />
            </button>
          </form>
        )}
      </ModalShell>
    );
  }

  if (modal === "googleAuth") {
    return (
      <ModalShell close={close}>
        <div className="modal-title">
          <Badge tone="sage">GOOGLE SIGN-IN</Badge>
          <h2>Masuk dengan Akun Google</h2>
          <p>
            Masuk ke TemuTani sebagai{" "}
            <b>{role === "vendor" ? "Akun Vendor / Pembeli B2B" : "Akun Petani"}</b>
          </p>
        </div>
        <div className="privacy-notice-pill">
          <Icon name="shield" size={18} />
          <span>
            <b>Privasi Akun Terjaga:</b> Demi keamanan dan kerahasiaan data pengguna, daftar akun
            sebelumnya tidak disimpan atau ditampilkan di layar ini.
          </span>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!customGoogleEmail.trim()) return;
            const derivedName =
              customGoogleName.trim() || customGoogleEmail.split("@")[0].replace(/[._]/g, " ");
            onGoogleLoginSuccess(customGoogleEmail.trim(), derivedName);
            setCustomGoogleEmail("");
            setCustomGoogleName("");
            close();
          }}
        >
          <label>
            Alamat email Google Anda
            <input
              required
              type="email"
              value={customGoogleEmail}
              onChange={(e) => setCustomGoogleEmail(e.target.value)}
              placeholder="namaanda@gmail.com"
            />
          </label>
          <label>
            Nama usaha / kelompok tani
            <input
              required
              value={customGoogleName}
              onChange={(e) => setCustomGoogleName(e.target.value)}
              placeholder="Contoh: UD Horas Makmur / KT Nauli"
            />
          </label>
          <button className="btn-primary full" type="submit">
            Lanjutkan dengan Google <Icon name="arrow" />
          </button>
        </form>
      </ModalShell>
    );
  }

  if (modal === "forgotPassword") {
    const resetForgotFlow = () => {
      setForgotStep("request");
      setRecoveryTarget("");
      setOtpInput("");
      setNewPasswordInput("");
      setConfirmNewPasswordInput("");
      setForgotError("");
    };

    return (
      <ModalShell
        close={() => {
          resetForgotFlow();
          close();
        }}
      >
        <div className="modal-title">
          <Badge tone="amber">PEMULIHAN AKUN</Badge>
          <h2>
            {forgotStep === "request"
              ? "Lupa Kata Sandi?"
              : forgotStep === "verify"
                ? "Verifikasi & Sandi Baru"
                : "Kata Sandi Diperbarui!"}
          </h2>
          <p>
            {forgotStep === "request"
              ? "Masukkan alamat email atau nomor WhatsApp terdaftar untuk menerima kode verifikasi pemulihan."
              : forgotStep === "verify"
                ? `Kode verifikasi 6 digit telah dikirimkan ke ${recoveryTarget}.`
                : "Kata sandi akun TemuTani Anda berhasil diatur ulang."}
          </p>
        </div>

        {forgotStep === "request" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!recoveryTarget.trim()) return;
              setForgotError("");
              setForgotStep("verify");
            }}
          >
            <label>
              Email atau Nomor WhatsApp Terdaftar
              <input
                required
                value={recoveryTarget}
                onChange={(e) => setRecoveryTarget(e.target.value)}
                placeholder="Contoh: nama@email.com atau 0821xxxxxxxx"
              />
            </label>
            <button className="btn-primary full" type="submit">
              Kirim Kode Verifikasi <Icon name="arrow" />
            </button>
            <button
              type="button"
              className="btn-text full"
              onClick={() => {
                resetForgotFlow();
                close();
              }}
            >
              Kembali ke halaman masuk
            </button>
          </form>
        )}

        {forgotStep === "verify" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (otpInput.trim().length < 4) {
                setForgotError("Masukkan kode verifikasi minimal 4 digit.");
                return;
              }
              if (newPasswordInput.length < 8) {
                setForgotError("Kata sandi baru minimal 8 karakter.");
                return;
              }
              if (newPasswordInput !== confirmNewPasswordInput) {
                setForgotError("Konfirmasi kata sandi baru tidak cocok.");
                return;
              }
              setForgotError("");
              setForgotStep("done");
            }}
          >
            <label>
              Kode Verifikasi (OTP)
              <input
                required
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                placeholder="Masukkan 6 digit kode OTP"
              />
            </label>
            <label>
              Kata Sandi Baru
              <input
                required
                type="password"
                value={newPasswordInput}
                onChange={(e) => setNewPasswordInput(e.target.value)}
                placeholder="Minimal 8 karakter"
              />
            </label>
            <label>
              Konfirmasi Kata Sandi Baru
              <input
                required
                type="password"
                value={confirmNewPasswordInput}
                onChange={(e) => setConfirmNewPasswordInput(e.target.value)}
                placeholder="Ulangi kata sandi baru"
              />
            </label>
            {forgotError && (
              <p style={{ color: "var(--red)", fontSize: 12, fontWeight: 700, marginBottom: 10 }}>
                {forgotError}
              </p>
            )}
            <button className="btn-primary full" type="submit">
              Simpan Kata Sandi Baru <Icon name="check" />
            </button>
          </form>
        )}

        {forgotStep === "done" && (
          <div className="success-modal">
            <div className="success-icon">
              <Icon name="check" size={38} />
            </div>
            <Badge tone="green">PEMULIHAN BERHASIL</Badge>
            <h3>Silakan Masuk Kembali</h3>
            <p>
              Akun <b>{recoveryTarget}</b> sudah aman dan siap digunakan dengan kata sandi baru
              Anda.
            </p>
            <button
              className="btn-primary full"
              onClick={() => {
                resetForgotFlow();
                close();
              }}
            >
              Lanjut ke Halaman Login <Icon name="arrow" />
            </button>
          </div>
        )}
      </ModalShell>
    );
  }

  if (modal === "account")
    return (
      <ModalShell close={close}>
        <div className="account-modal-head">
          <span>
            {roleNames[role]
              .split(" ")
              .map((word) => word[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
          </span>
          <div>
            <Badge tone="green">
              <Icon name="shield" size={13} /> {loggedIn ? "Sesi terverifikasi" : "Sesi berakhir"}
            </Badge>
            <h2>{roleNames[role]}</h2>
            <p>
              {userEmail ||
                `Akun ${
                  role === "owner"
                    ? "Admin Internal"
                    : role === "farmer"
                      ? isFarmerPro
                        ? "Petani PRO ⭐"
                        : "Petani (Toko)"
                      : isVendorPro
                        ? "Vendor PRO ⭐"
                        : "Vendor B2B"
                }`}
            </p>
          </div>
        </div>
        <div className="account-actions">
          {role !== "owner" && (
            <button
              onClick={() => {
                setProTargetRole(role === "farmer" ? "farmer" : "vendor");
                open("pro");
              }}
            >
              <Icon name="star" />
              <span>
                <b>Kelola Paket Langganan Pro</b>
                <small>Upgrade Vendor Pro atau Petani Pro otomatis</small>
              </span>
              <Icon name="arrow" />
            </button>
          )}
          <button onClick={() => open("profile")}>
            <Icon name="user" />
            <span>
              <b>Edit profil &amp; foto</b>
              <small>Bio, kontak, dan identitas</small>
            </span>
            <Icon name="arrow" />
          </button>
          <button onClick={() => open("changePassword")}>
            <Icon name="shield" />
            <span>
              <b>Ubah kata sandi</b>
              <small>Perbarui keamanan akun</small>
            </span>
            <Icon name="arrow" />
          </button>
          <button
            onClick={() => {
              setLoggedIn(false);
              close();
            }}
          >
            <Icon name="arrow" />
            <span>
              <b>Logout</b>
              <small>Keluar dari akun ini</small>
            </span>
            <Icon name="arrow" />
          </button>
          <button className="danger" onClick={() => open("deleteAccount")}>
            <Icon name="x" />
            <span>
              <b>Hapus akun</b>
              <small>Tindakan permanen</small>
            </span>
            <Icon name="arrow" />
          </button>
        </div>
      </ModalShell>
    );
  if (modal === "login")
    return (
      <ModalShell close={close}>
        <div className="modal-title">
          <Badge tone="sage">LOGIN AMAN</Badge>
          <h2>Masuk ke TemuTani</h2>
          <p>Sesi saat ini: {roleNames[role]}</p>
        </div>
        <label>
          Email atau nomor WhatsApp
          <input defaultValue={userEmail || ""} />
        </label>
        <label>
          Kata sandi
          <input type="password" />
        </label>
        <button
          className="btn-primary full"
          onClick={() => {
            setLoggedIn(true);
            close();
          }}
        >
          Login
        </button>
      </ModalShell>
    );
  if (modal === "changePassword")
    return (
      <ModalShell close={close}>
        <div className="modal-title">
          <Badge tone="amber">KEAMANAN AKUN</Badge>
          <h2>Ubah kata sandi</h2>
          <p>Gunakan minimal 8 karakter dengan angka dan simbol.</p>
        </div>
        <label>
          Kata sandi saat ini
          <input type="password" />
        </label>
        <label>
          Kata sandi baru
          <input type="password" />
        </label>
        <label>
          Ulangi kata sandi baru
          <input type="password" />
        </label>
        <button className="btn-primary full" onClick={close}>
          Simpan kata sandi baru
        </button>
      </ModalShell>
    );
  if (modal === "deleteAccount")
    return (
      <ModalShell close={close}>
        <div className="delete-warning">
          <Icon name="shield" size={30} />
          <h2>Hapus akun secara permanen?</h2>
          <p>
            Profil, riwayat pesanan, dan ulasan tidak dapat dipulihkan. Ketik <b>HAPUS</b> untuk
            melanjutkan.
          </p>
        </div>
        <label>
          Konfirmasi
          <input placeholder="Ketik HAPUS" />
        </label>
        <button
          className="danger-button"
          onClick={() => {
            onResetDemoData();
            setLoggedIn(false);
            close();
          }}
        >
          Hapus akun saya
        </button>
        <button className="btn-text full" onClick={close}>
          Batalkan
        </button>
      </ModalShell>
    );
  if (modal === "profile")
    return (
      <ModalShell close={close} wide>
        <div className="modal-title">
          <Badge tone="green">PROFIL TERVERIFIKASI</Badge>
          <h2>Kelola profil</h2>
          <p>Informasi lengkap membangun kepercayaan mitra.</p>
        </div>
        <div className="edit-profile">
          <div className="photo-upload">
            <div>
              {profilePhoto ? <img src={profilePhoto} alt="Preview foto profil" /> : "TT"}
              <button>
                <Icon name="camera" />
              </button>
            </div>
            <span>
              <b>Foto profil</b>
              <small>JPG atau PNG, maks. 2 MB</small>
              <label className="upload-control">
                Unggah / perbarui foto
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  hidden
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      const url = await uploadMediaFile(file, "profil");
                      setProfilePhoto(url);
                    }
                  }}
                />
              </label>
            </span>
          </div>
          <div className="form-grid">
            <label>
              Nama usaha / kelompok tani
              <input defaultValue={userName || ""} />
            </label>
            <label>
              Penanggung jawab
              <input defaultValue="Pengelola Akun" />
            </label>
          </div>
          <label>
            Bio / keterangan singkat
            <textarea defaultValue="Mitra ekosistem pertanian digital TemuTani Toba–Samosir." />
          </label>
        </div>
        <button className="btn-primary full" onClick={close}>
          Simpan perubahan
        </button>
      </ModalShell>
    );
  if (modal === "checkout" && selected) {
    const subtotal = selected.price * qty,
      fee = isVendorPro ? 0 : subtotal * 0.03;
    return (
      <ModalShell close={close} wide>
        <div className="checkout-head">
          <img src={selected.image} alt={selected.name} />
          <div>
            <Badge tone="sage">{selected.name}</Badge>
            <h2>{selected.variant}</h2>
            <p>
              {selected.farmer} · {selected.location}
            </p>
          </div>
        </div>
        <div className="checkout-grid">
          <div>
            <h3>Atur pesanan</h3>
            <label>Jumlah kebutuhan</label>
            <div className="qty-stepper">
              <button onClick={() => setQty(Math.max(10, qty - 10))}>−</button>
              <input value={qty} onChange={(e) => setQty(+e.target.value)} />
              <span>kg</span>
              <button onClick={() => setQty(qty + 10)}>+</button>
            </div>
            <label>Catatan kemasan &amp; pengantaran</label>
            <textarea placeholder="Contoh: kemasan 25 kg, kirim ke gudang Balige..." />
            <div className="logistic-note">
              <Icon name="truck" />
              <span>
                <b>Logistik lokal Toba–Samosir</b>
                <small>Estimasi 1–2 hari setelah petani mengonfirmasi.</small>
              </span>
            </div>
          </div>
          <div className="payment-summary">
            <h3>Ringkasan biaya</h3>
            <div>
              <span>
                {qty} kg × {rupiah(selected.price)}
              </span>
              <b>{rupiah(subtotal)}</b>
            </div>
            <div>
              <span>Biaya layanan platform ({isVendorPro ? "Gratis PRO ⭐" : "3%"})</span>
              <b>{rupiah(fee)}</b>
            </div>
            <div>
              <span>Estimasi logistik</span>
              <b>Rp 85.000</b>
            </div>
            <div className="pay-total">
              <span>Total pembayaran</span>
              <strong>{rupiah(subtotal + fee + 85000)}</strong>
            </div>
            <button className="btn-primary full" onClick={() => open("payment")}>
              Pilih pembayaran <Icon name="arrow" />
            </button>
          </div>
        </div>
      </ModalShell>
    );
  }
  if (modal === "payment") {
    const feeRate = isVendorPro ? 1.0 : 1.03;
    return (
      <ModalShell close={close} wide>
        <div className="modal-title">
          <Badge tone="sage">PEMBAYARAN AMAN</Badge>
          <h2>Pilih metode pembayaran</h2>
          <p>Pilih kanal pembayaran yang paling nyaman untuk bisnis Anda.</p>
        </div>
        <div className="payment-tabs" role="tablist">
          {Object.keys(paymentGroups).map((tab) => (
            <button
              key={tab}
              className={payTab === tab ? "active" : ""}
              onClick={() => {
                setPayTab(tab);
                setPay(paymentGroups[tab][0]);
              }}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="payment-methods tabbed">
          <section>
            <h3>{payTab}</h3>
            <div>
              {paymentGroups[payTab].map((method) => (
                <label key={method} className={pay === method ? "selected" : ""}>
                  <input type="radio" checked={pay === method} onChange={() => setPay(method)} />
                  <span className="bank-logo">{method.slice(0, 2).toUpperCase()}</span>
                  <b>{method}</b>
                  <i />
                </label>
              ))}
            </div>
          </section>
        </div>
        <div className="payment-bar">
          <div>
            <span>Total pembayaran</span>
            <strong>{selected ? rupiah(selected.price * qty * feeRate + 85000) : "Rp 89.000"}</strong>
          </div>
          <button
            className="btn-primary"
            onClick={async () => {
              const newCode = `TT-${Math.floor(240500 + Math.random() * 99)}`;
              const totalPaid = selected ? selected.price * qty * feeRate + 85000 : 89000;
              const orderLabel = selected
                ? `${selected.name} · ${qty} kg`
                : "Pesanan Komoditas";
              setOrderRefCode(newCode);
              await addOrder(totalPaid, orderLabel, newCode);
              open("success");
            }}
          >
            Bayar dengan {pay}
          </button>
        </div>
      </ModalShell>
    );
  }
  if (modal === "success") {
    const waText = encodeURIComponent(
      `Horas TemuTani! Saya ingin melakukan koordinasi pesanan:\n` +
        `• Nomor Pesanan: ${orderRefCode}\n` +
        `• Produk: ${selected ? `${selected.name} (${selected.variant})` : "Pesanan Agregasi"}\n` +
        `• Jumlah: ${qty} kg\n` +
        `• Pemesan: ${roleNames[role]}`,
    );
    return (
      <ModalShell close={close}>
        <div className="success-modal">
          <div className="success-icon">
            <Icon name="check" size={40} />
          </div>
          <Badge tone="green">PEMBAYARAN BERHASIL</Badge>
          <h2>Pesanan sudah diteruskan!</h2>
          <p>Petani akan memeriksa pesanan Anda. Status dapat dipantau dari menu Pengantaran.</p>
          <div className="success-ref">
            <span>Nomor pesanan</span>
            <b>{orderRefCode}</b>
          </div>
          <button
            className="wa-btn full"
            onClick={() =>
              window.open(`https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${waText}`, "_blank")
            }
          >
            <Icon name="phone" /> Koordinasi via WhatsApp
          </button>
          <button className="btn-text" onClick={close}>
            Kembali ke pasar
          </button>
        </div>
      </ModalShell>
    );
  }
  if (modal === "review")
    return (
      <ModalShell close={close}>
        <div className="modal-title">
          <Badge tone="gold">PENILAIAN PESANAN</Badge>
          <h2>Bagaimana kualitas panennya?</h2>
          <p>Ulasan Anda membantu petani terbaik tampil lebih tinggi.</p>
        </div>
        <div className="review-stars" aria-label={`${reviewRating} dari 5 bintang`}>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              className={star <= reviewRating ? "active" : ""}
              onClick={() => setReviewRating(star)}
              aria-label={`${star} bintang`}
            >
              ★
            </button>
          ))}
        </div>
        <label>
          Bagikan pengalaman
          <textarea placeholder="Ceritakan kualitas, kemasan, dan ketepatan pengiriman..." />
        </label>
        <button className="btn-primary full" onClick={close}>
          Kirim penilaian
        </button>
      </ModalShell>
    );
  return null;
}

export default function App() {
  const isAdminRoute =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("admin") === "true";

  const savedSession = useMemo(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const [role, setRole] = useState<Role>(
    isAdminRoute ? "owner" : (savedSession?.role as Role) || "vendor",
  );
  const [farmerVerification, setFarmerVerification] = useState<FarmerVerificationData | null>(
    savedSession?.farmerVerification || null,
  );
  const [isVendorPro, setIsVendorPro] = useState<boolean>(Boolean(savedSession?.isVendorPro));
  const [isFarmerPro, setIsFarmerPro] = useState<boolean>(Boolean(savedSession?.isFarmerPro));
  const [proTargetRole, setProTargetRole] = useState<ProTargetRole>("vendor");

  const [authRoleChoice, setAuthRoleChoice] = useState<PublicRole>("vendor");
  const [loggedIn, setLoggedIn] = useState<boolean>(Boolean(savedSession?.loggedIn));
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [userEmail, setUserEmail] = useState<string>(savedSession?.userEmail || "");
  const [userName, setUserName] = useState<string>(savedSession?.userName || "");
  const [infoPage, setInfoPage] = useState<InfoPageKey | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [nav, setNav] = useState<Nav>("beranda");
  const [farmerTab, setFarmerTab] = useState<FarmerTab>("upload");
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [savedIds, setSavedIds] = useState<number[]>(savedSession?.savedIds || []);
  const [ordersList, setOrdersList] = useState<OrderItem[]>(initialOrders);
  const [rfqsList, setRfqsList] = useState<RfqItem[]>(initialRfqs);
  const [selected, setSelected] = useState<Product | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<AccountProfile | null>(null);
  const [revenue, setRevenue] = useState<number>(0);
  const [orders, setOrders] = useState<number>(0);
  const [profilePhotos, setProfilePhotos] = useState<Partial<Record<Role, string>>>({});
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  // Ambil data real-time dari Supabase saat website dibuka
  useEffect(() => {
    async function loadSupabaseData() {
      const [prodRes, ordRes, rfqRes] = await Promise.all([
        supabase.from("products").select("*").order("created_at", { ascending: false }),
        supabase.from("orders").select("*").order("created_at", { ascending: false }),
        supabase.from("rfqs").select("*").order("created_at", { ascending: false }),
      ]);

      if (prodRes.data) {
        setProducts(
          prodRes.data.map((row) => ({
            id: row.id,
            name: row.name,
            variant: row.variant,
            farmer: row.farmer,
            location: row.location,
            rating: Number(row.rating) || 5.0,
            stock: row.stock,
            price: row.price,
            specs: row.specs || [],
            image: row.image,
            promoted: row.promoted,
            fresh: row.fresh,
            verified: row.verified,
            harvestDate: row.harvest_date,
            weeklyCapacity: row.weekly_capacity,
            notes: row.notes,
          })),
        );
      }

      if (ordRes.data) {
        setOrdersList(
          ordRes.data.map((row) => ({
            id: row.id,
            item: row.item,
            farmer: row.farmer,
            status: row.status,
            step: row.step,
            value: row.value,
            qcPhoto: row.qc_photo,
            date: row.date_label,
          })),
        );
        const totalRev = ordRes.data.reduce(
          (sum, row) => sum + Number(row.amount_numeric || 0),
          0,
        );
        setRevenue(totalRev);
        setOrders(ordRes.data.length);
      }

      if (rfqRes.data) {
        setRfqsList(
          rfqRes.data.map((row) => ({
            id: row.id,
            buyer: row.buyer,
            productName: row.product_name,
            variant: row.variant,
            qty: row.qty,
            offeredPrice: row.offered_price,
            originalPrice: row.original_price,
            schedule: row.schedule,
            status: row.status,
          })),
        );
      }
    }

    loadSupabaseData();
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    if (isAdminRoute) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          role,
          farmerVerification,
          isVendorPro,
          isFarmerPro,
          loggedIn,
          userEmail,
          userName,
          savedIds,
        }),
      );
    } catch {
      // Abaikan jika penyimpanan penuh
    }
  }, [
    isAdminRoute,
    role,
    farmerVerification,
    isVendorPro,
    isFarmerPro,
    loggedIn,
    userEmail,
    userName,
    savedIds,
  ]);

  const open = (m: Modal) => setModal(m);

  const openProModalForTarget = (target: ProTargetRole) => {
    setProTargetRole(target);
    open("pro");
  };

  const syncUserProfileToSupabase = async (
    nextRole: PublicRole,
    email: string,
    name: string,
    farmerData?: FarmerVerificationData,
  ) => {
    if (!email) return;
    await supabase.from("profiles").upsert(
      {
        email,
        name: name || (nextRole === "farmer" ? "Kelompok Tani Mitra" : "Akun Vendor"),
        role: nextRole,
        nik: farmerData?.nik || null,
        farm_group_name: farmerData?.farmGroupName || null,
        farm_location: farmerData?.farmLocation || null,
        land_area_ha: farmerData?.landAreaHa || null,
        primary_commodity: farmerData?.primaryCommodity || null,
      },
      { onConflict: "email" },
    );
  };

  const handleAddProductToSupabase = async (p: Product) => {
    setProducts((prev) => [p, ...prev]);
    const { data } = await supabase
      .from("products")
      .insert({
        farmer_email: userEmail || null,
        name: p.name,
        variant: p.variant,
        farmer: p.farmer,
        location: p.location,
        rating: p.rating,
        stock: p.stock,
        price: p.price,
        specs: p.specs,
        image: p.image,
        promoted: p.promoted,
        fresh: p.fresh,
        verified: p.verified,
        harvest_date: p.harvestDate,
        weekly_capacity: p.weeklyCapacity,
        notes: p.notes,
      })
      .select()
      .single();

    if (data) {
      setProducts((prev) => prev.map((item) => (item.id === p.id ? { ...item, id: data.id } : item)));
    }
  };

  const handleActivateProAccount = async (
    target: ProTargetRole,
    exactAmountPaid: number,
    senderMethod: string,
  ) => {
    const activeFarmName = farmerVerification?.farmGroupName || userName || "Toko Petani";
    setRevenue((r) => r + exactAmountPaid);

    if (target === "vendor") {
      setIsVendorPro(true);
    } else {
      setIsFarmerPro(true);
      setProducts((prev) =>
        prev.map((p) => (p.farmer === activeFarmName ? { ...p, promoted: true, verified: true } : p)),
      );
      await supabase
        .from("products")
        .update({ promoted: true, verified: true })
        .eq("farmer", activeFarmName);
    }

    if (userEmail) {
      await supabase.from("profiles").update({ is_pro: true }).eq("email", userEmail);
    }

    const proOrderId = `PRO-${Math.floor(1000 + Math.random() * 8999)}`;
    const proLabel = `Aktivasi Otomatis ${target === "vendor" ? "Vendor PRO" : "Petani PRO"} (${senderMethod})`;
    const formattedAmount = rupiah(exactAmountPaid);

    setOrdersList((prev) => [
      {
        id: proOrderId,
        item: proLabel,
        farmer: `DANA/GoPay ${ADMIN_EWALLET_NUMBER}`,
        status: "Sampai",
        step: 5,
        value: formattedAmount,
        date: "Aktif Otomatis",
      },
      ...prev,
    ]);

    await supabase.from("orders").insert({
      id: proOrderId,
      buyer_email: userEmail || null,
      item: proLabel,
      farmer: `DANA/GoPay ${ADMIN_EWALLET_NUMBER}`,
      status: "Sampai",
      step: 5,
      value: formattedAmount,
      amount_numeric: exactAmountPaid,
      date_label: "Aktif Otomatis",
    });
  };

  const toggleSaveProduct = (productId: number) => {
    setSavedIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [productId, ...prev],
    );
  };

  const addOrder = async (v: number, label = "Pesanan Komoditas", orderId?: string) => {
    const id = orderId || `TT-${Math.floor(240500 + Math.random() * 99)}`;
    const farmerName = selected?.farmer || "Mitra Petani Toba";
    const formattedValue = rupiah(Math.round(v));

    setRevenue((r) => r + v);
    setOrders((o) => o + 1);
    setOrdersList((prev) => [
      {
        id,
        item: label,
        farmer: farmerName,
        status: "Sedang dicek",
        step: 1,
        value: formattedValue,
        date: "Baru saja",
      },
      ...prev,
    ]);

    await supabase.from("orders").insert({
      id,
      buyer_email: userEmail || null,
      item: label,
      farmer: farmerName,
      status: "Sedang dicek",
      step: 1,
      value: formattedValue,
      amount_numeric: Math.round(v),
      date_label: "Baru saja",
    });

    if (!modal) open("success");
  };

  const handleUploadQcPhoto = async (orderId: string, file: File) => {
    const photoUrl = await uploadMediaFile(file, "qc-timbang");
    setOrdersList((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, qcPhoto: photoUrl } : o)),
    );
    await supabase.from("orders").update({ qc_photo: photoUrl }).eq("id", orderId);
  };

  const handleSubmitRfq = async (newRfq: RfqItem) => {
    setRfqsList((prev) => [newRfq, ...prev]);
    await supabase.from("rfqs").insert({
      id: newRfq.id,
      buyer: newRfq.buyer,
      buyer_email: userEmail || null,
      product_name: newRfq.productName,
      variant: newRfq.variant,
      qty: newRfq.qty,
      offered_price: newRfq.offeredPrice,
      original_price: newRfq.originalPrice,
      schedule: newRfq.schedule,
      status: newRfq.status,
    });
  };

  const handleRespondRfq = async (id: string, decision: "Diterima" | "Ditolak") => {
    setRfqsList((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: decision } : r)),
    );
    await supabase.from("rfqs").update({ status: decision }).eq("id", id);
  };

  const handleResetDemoData = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setSavedIds([]);
    setFarmerVerification(null);
    setIsVendorPro(false);
    setIsFarmerPro(false);
  };

  const OfflineAlert = !isOnline ? (
    <div className="offline-banner">
      Koneksi internet terputus — Anda sedang dalam mode hemat offline. Beberapa gambar mungkin tidak
      dimuat.
    </div>
  ) : null;

  if (infoPage) {
    return (
      <>
        <MobileResponsiveStyles />
        {OfflineAlert}
        <InfoPage page={infoPage} back={() => setInfoPage(null)} />
      </>
    );
  }

  if (isAdminRoute) {
    if (!adminAuthenticated) {
      return (
        <>
          <MobileResponsiveStyles />
          {OfflineAlert}
          <AdminLoginGate
            onSuccess={() => {
              setRole("owner");
              setAdminAuthenticated(true);
              setLoggedIn(true);
            }}
            onExit={() => {
              window.location.href = window.location.pathname;
            }}
          />
        </>
      );
    }
    return (
      <div className="app">
        <MobileResponsiveStyles />
        {OfflineAlert}
        <Header
          role="owner"
          open={open}
          loggedIn={true}
          userEmail="admin@temutani.id"
          userName="Admin TemuTani"
          profilePhoto={profilePhotos.owner}
          onLogoutAdmin={() => {
            setAdminAuthenticated(false);
            window.location.href = window.location.pathname;
          }}
          savedCount={savedIds.length}
          onOpenSaved={() => {}}
          isVendorPro={false}
          isFarmerPro={false}
          onOpenProModal={() => {}}
        />
        <OwnerView revenue={revenue} orders={orders} productsCount={products.length} />
        <Footer openInfo={setInfoPage} />
        <AppModals
          modal={modal}
          close={() => setModal(null)}
          selected={selected}
          setSelected={setSelected}
          selectedAccount={selectedAccount}
          products={products}
          open={open}
          addOrder={addOrder}
          onSubmitRfq={handleSubmitRfq}
          role="owner"
          loggedIn={true}
          setLoggedIn={(val) => {
            if (!val) {
              setAdminAuthenticated(false);
              window.location.href = window.location.pathname;
            }
          }}
          onGoogleLoginSuccess={() => {}}
          userName="Admin TemuTani"
          userEmail="admin@temutani.id"
          profilePhoto={profilePhotos.owner}
          setProfilePhoto={(url) => setProfilePhotos((photos) => ({ ...photos, owner: url }))}
          onResetDemoData={handleResetDemoData}
          proTargetRole={proTargetRole}
          setProTargetRole={setProTargetRole}
          isVendorPro={isVendorPro}
          isFarmerPro={isFarmerPro}
          onActivateProAccount={handleActivateProAccount}
        />
      </div>
    );
  }

  if (!loggedIn) {
    return (
      <>
        <MobileResponsiveStyles />
        {OfflineAlert}
        <AuthPage
          selectedRole={authRoleChoice}
          setSelectedRole={setAuthRoleChoice}
          onLogin={async (nextRole, email = "", name = "", farmerData) => {
            setRole(nextRole);
            const activeFarmerData =
              farmerData ||
              (nextRole === "farmer"
                ? {
                    nik: "1212011205850004",
                    farmGroupName: name || "Kelompok Tani Mitra",
                    farmLocation: "Laguboti, Toba",
                    landAreaHa: "2.0",
                    primaryCommodity: "Beras Toba",
                    verifiedAt: "Terverifikasi",
                  }
                : undefined);

            if (activeFarmerData) {
              setFarmerVerification(activeFarmerData);
            }
            setNav("beranda");
            setFarmerTab("upload");
            if (email) setUserEmail(email);
            if (name) setUserName(name);
            setLoggedIn(true);
            await syncUserProfileToSupabase(nextRole, email, name, activeFarmerData);
          }}
          openGoogleModal={() => {
            setRole(authRoleChoice);
            open("googleAuth");
          }}
          openForgotPassword={() => open("forgotPassword")}
          openInfo={setInfoPage}
        />
        <AppModals
          modal={modal}
          close={() => setModal(null)}
          selected={selected}
          setSelected={setSelected}
          selectedAccount={selectedAccount}
          products={products}
          open={open}
          addOrder={addOrder}
          onSubmitRfq={handleSubmitRfq}
          role={authRoleChoice}
          loggedIn={loggedIn}
          setLoggedIn={setLoggedIn}
          onGoogleLoginSuccess={async (email, name) => {
            setRole(authRoleChoice);
            const activeFarmerData =
              authRoleChoice === "farmer"
                ? {
                    nik: "1212011205850004",
                    farmGroupName: name || "Kelompok Tani Mitra",
                    farmLocation: "Laguboti, Toba",
                    landAreaHa: "2.0",
                    primaryCommodity: "Beras Toba",
                    verifiedAt: "Terverifikasi",
                  }
                : undefined;

            if (activeFarmerData) {
              setFarmerVerification(activeFarmerData);
              setFarmerTab("upload");
            }
            setUserEmail(email);
            setUserName(name);
            setLoggedIn(true);
            await syncUserProfileToSupabase(authRoleChoice, email, name, activeFarmerData);
          }}
          userName={userName}
          userEmail={userEmail}
          profilePhoto={profilePhotos[authRoleChoice]}
          setProfilePhoto={(url) =>
            setProfilePhotos((photos) => ({ ...photos, [authRoleChoice]: url }))
          }
          onResetDemoData={handleResetDemoData}
          proTargetRole={proTargetRole}
          setProTargetRole={setProTargetRole}
          isVendorPro={isVendorPro}
          isFarmerPro={isFarmerPro}
          onActivateProAccount={handleActivateProAccount}
        />
      </>
    );
  }

  const pendingRfqsCount = rfqsList.filter((r) => r.status === "Menunggu Respons").length;

  return (
    <div className="app">
      <MobileResponsiveStyles />
      {OfflineAlert}
      <Header
        role={role}
        open={open}
        loggedIn={loggedIn}
        userEmail={userEmail}
        userName={userName}
        profilePhoto={profilePhotos[role]}
        onLogoutAdmin={() => {}}
        savedCount={savedIds.length}
        onOpenSaved={() => {
          setNav("disukai");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        isVendorPro={isVendorPro}
        isFarmerPro={isFarmerPro}
        onOpenProModal={openProModalForTarget}
      />
      {role === "vendor" ? (
        <VendorView
          open={open}
          products={products}
          setSelected={setSelected}
          addOrder={addOrder}
          nav={nav}
          setNav={setNav}
          profilePhoto={profilePhotos[role]}
          setSelectedAccount={setSelectedAccount}
          userName={userName}
          userEmail={userEmail}
          ordersList={ordersList}
          onUploadQcPhoto={handleUploadQcPhoto}
          rfqsList={rfqsList}
          savedIds={savedIds}
          onToggleSave={toggleSaveProduct}
          isVendorPro={isVendorPro}
          onOpenProModal={openProModalForTarget}
        />
      ) : (
        <FarmerView
          addProduct={handleAddProductToSupabase}
          products={products}
          rfqsList={rfqsList}
          onRespondRfq={handleRespondRfq}
          farmerTab={farmerTab}
          setFarmerTab={setFarmerTab}
          userName={userName}
          farmerVerification={farmerVerification}
          isFarmerPro={isFarmerPro}
          onOpenProModal={openProModalForTarget}
        />
      )}
      <Footer openInfo={setInfoPage} />

      <button className="floating-feedback-btn" onClick={() => open("feedback")}>
        <Icon name="star" size={14} /> Beri Masukan
      </button>

      {role === "vendor" && (
        <nav className="mobile-nav">
          {[
            ["beranda", "home", "Beranda", "Pasar"],
            ["disukai", "heart", "Disukai", "Simpan"],
            ["notifikasi", "bell", "Notifikasi", "Update"],
            ["pengantaran", "truck", "Pengantaran", "Lacak"],
            ["profil", "user", "Saya", "Akun"],
          ].map((x) => (
            <button
              key={x[0]}
              className={nav === x[0] ? "active" : ""}
              onClick={() => {
                setNav(x[0] as Nav);
                scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <Icon name={x[1]} />
              <b>{x[2]}</b>
              <small>{x[3]}</small>
              {x[0] === "notifikasi" && <i>{1 + (isVendorPro ? 1 : 0)}</i>}
              {x[0] === "disukai" && savedIds.length > 0 && <i>{savedIds.length}</i>}
            </button>
          ))}
        </nav>
      )}

      {role === "farmer" && (
        <nav className="mobile-nav">
          {[
            ["upload", "plus", "Unggah", "Panen Baru"],
            ["inventory", "store", "Toko Saya", "Etalase"],
            ["orders", "bell", "Pesanan", "RFQ & Order"],
          ].map((x) => (
            <button
              key={x[0]}
              className={farmerTab === x[0] ? "active" : ""}
              onClick={() => {
                setFarmerTab(x[0] as FarmerTab);
                scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <Icon name={x[1]} />
              <b>{x[2]}</b>
              <small>{x[3]}</small>
              {x[0] === "orders" && pendingRfqsCount > 0 && <i>{pendingRfqsCount}</i>}
            </button>
          ))}
        </nav>
      )}

      <AppModals
        modal={modal}
        close={() => setModal(null)}
        selected={selected}
        setSelected={setSelected}
        selectedAccount={selectedAccount}
        products={products}
        open={open}
        addOrder={addOrder}
        onSubmitRfq={handleSubmitRfq}
        role={role}
        loggedIn={loggedIn}
        setLoggedIn={setLoggedIn}
        onGoogleLoginSuccess={async (email, name) => {
          setUserEmail(email);
          setUserName(name);
          setLoggedIn(true);
          await syncUserProfileToSupabase(role === "farmer" ? "farmer" : "vendor", email, name);
        }}
        userName={userName}
        userEmail={userEmail}
        profilePhoto={profilePhotos[role]}
        setProfilePhoto={(url) => setProfilePhotos((photos) => ({ ...photos, [role]: url }))}
        onResetDemoData={handleResetDemoData}
        proTargetRole={proTargetRole}
        setProTargetRole={setProTargetRole}
        isVendorPro={isVendorPro}
        isFarmerPro={isFarmerPro}
        onActivateProAccount={handleActivateProAccount}
      />
    </div>
  );
}