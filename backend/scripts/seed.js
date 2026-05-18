import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const rawUsers = [
  { id: 'usr-0', name: 'Admin', email: 'admin@packcatalog.com', role: 'admin', status: 'active' },
  { id: 'usr-1', name: 'Alice Johnson', email: 'alice@packcatalog.com', role: 'admin', status: 'active' },
  { id: 'usr-2', name: 'Bob Smith', email: 'bob@packcatalog.com', role: 'editor', status: 'active' },
  { id: 'usr-3', name: 'Carol Williams', email: 'carol@packcatalog.com', role: 'editor', status: 'active' },
  { id: 'usr-4', name: 'David Brown', email: 'david@packcatalog.com', role: 'editor', status: 'active' },
  { id: 'usr-5', name: 'Eve Davis', email: 'eve@packcatalog.com', role: 'editor', status: 'inactive' },
  { id: 'usr-6', name: 'Frank Miller', email: 'frank@packcatalog.com', role: 'editor', status: 'active' },
  { id: 'usr-7', name: 'Grace Wilson', email: 'grace@packcatalog.com', role: 'editor', status: 'active' },
  { id: 'usr-8', name: 'Henry Moore', email: 'henry@packcatalog.com', role: 'editor', status: 'inactive' },
  { id: 'usr-9', name: 'Iris Taylor', email: 'iris@packcatalog.com', role: 'editor', status: 'active' },
  { id: 'usr-10', name: 'Jack Anderson', email: 'jack@packcatalog.com', role: 'editor', status: 'active' },
  { id: 'usr-11', name: 'Customer Demo', email: 'customer@packcatalog.com', role: 'customer', status: 'active' },
];

const categories = [
  { id: 'cat-1', name: 'Boxes & Cartons', slug: 'boxes-cartons', image: 'https://picsum.photos/seed/boxes/400/300', subcategoryCount: 3, subcategories: JSON.stringify(['sub-1', 'sub-2', 'sub-3']) },
  { id: 'cat-2', name: 'Bags & Pouches', slug: 'bags-pouches', image: 'https://picsum.photos/seed/bags/400/300', subcategoryCount: 3, subcategories: JSON.stringify(['sub-4', 'sub-5', 'sub-6']) },
  { id: 'cat-3', name: 'Labels & Stickers', slug: 'labels-stickers', image: 'https://picsum.photos/seed/labels/400/300', subcategoryCount: 2, subcategories: JSON.stringify(['sub-7', 'sub-8']) },
  { id: 'cat-4', name: 'Tapes & Adhesives', slug: 'tapes-adhesives', image: 'https://picsum.photos/seed/tapes/400/300', subcategoryCount: 2, subcategories: JSON.stringify(['sub-9', 'sub-10']) },
  { id: 'cat-5', name: 'Protective Packaging', slug: 'protective-packaging', image: 'https://picsum.photos/seed/protective/400/300', subcategoryCount: 2, subcategories: JSON.stringify(['sub-11', 'sub-12']) },
];

const subcategories = [
  { id: 'sub-1', categoryId: 'cat-1', name: 'Corrugated Boxes', slug: 'corrugated-boxes', image: 'https://picsum.photos/seed/corrugated/400/300', productCount: 4 },
  { id: 'sub-2', categoryId: 'cat-1', name: 'Folding Cartons', slug: 'folding-cartons', image: 'https://picsum.photos/seed/folding/400/300', productCount: 3 },
  { id: 'sub-3', categoryId: 'cat-1', name: 'Rigid Boxes', slug: 'rigid-boxes', image: 'https://picsum.photos/seed/rigid/400/300', productCount: 2 },
  { id: 'sub-4', categoryId: 'cat-2', name: 'Poly Bags', slug: 'poly-bags', image: 'https://picsum.photos/seed/polybags/400/300', productCount: 3 },
  { id: 'sub-5', categoryId: 'cat-2', name: 'Stand-Up Pouches', slug: 'stand-up-pouches', image: 'https://picsum.photos/seed/pouches/400/300', productCount: 2 },
  { id: 'sub-6', categoryId: 'cat-2', name: 'Paper Bags', slug: 'paper-bags', image: 'https://picsum.photos/seed/paperbags/400/300', productCount: 2 },
  { id: 'sub-7', categoryId: 'cat-3', name: 'Product Labels', slug: 'product-labels', image: 'https://picsum.photos/seed/productlabels/400/300', productCount: 2 },
  { id: 'sub-8', categoryId: 'cat-3', name: 'Barcode Labels', slug: 'barcode-labels', image: 'https://picsum.photos/seed/barcodes/400/300', productCount: 2 },
  { id: 'sub-9', categoryId: 'cat-4', name: 'Packing Tapes', slug: 'packing-tapes', image: 'https://picsum.photos/seed/packtape/400/300', productCount: 2 },
  { id: 'sub-10', categoryId: 'cat-4', name: 'Double-Sided Tapes', slug: 'double-sided-tapes', image: 'https://picsum.photos/seed/doubletape/400/300', productCount: 1 },
  { id: 'sub-11', categoryId: 'cat-5', name: 'Bubble Wrap', slug: 'bubble-wrap', image: 'https://picsum.photos/seed/bubblewrap/400/300', productCount: 2 },
  { id: 'sub-12', categoryId: 'cat-5', name: 'Foam Packaging', slug: 'foam-packaging', image: 'https://picsum.photos/seed/foam/400/300', productCount: 1 },
];

const products = [
  { id: 'prod-1', name: 'Heavy-Duty Corrugated Box', subcategoryId: 'sub-1', images: JSON.stringify(['https://picsum.photos/seed/prod1a/600/500', 'https://picsum.photos/seed/prod1b/600/500', 'https://picsum.photos/seed/prod1c/600/500']), basePrice: 2.50, unit: 'pieces', features: JSON.stringify(['feat-1', 'feat-2', 'feat-3']), status: 'active', featured: true, seoTitle: 'Heavy-Duty Corrugated Boxes - Bulk Wholesale', description: 'Industrial-strength corrugated boxes designed for heavy-duty shipping and storage. Made from high-quality kraft paper with superior stacking strength. Ideal for retail, e-commerce, and warehouse operations.', stock: 150 },
  { id: 'prod-2', name: 'Standard Corrugated Mailer', subcategoryId: 'sub-1', images: JSON.stringify(['https://picsum.photos/seed/prod2a/600/500', 'https://picsum.photos/seed/prod2b/600/500']), basePrice: 1.20, unit: 'pieces', features: JSON.stringify(['feat-1', 'feat-2']), status: 'active', featured: false, seoTitle: 'Standard Corrugated Mailer Boxes Wholesale', description: 'Lightweight and sturdy corrugated mailer boxes perfect for e-commerce shipments. Self-locking design requires no tape. Available in multiple sizes.', stock: 200 },
  { id: 'prod-3', name: 'Custom Print Corrugated Box', subcategoryId: 'sub-1', images: JSON.stringify(['https://picsum.photos/seed/prod3a/600/500']), basePrice: 3.80, unit: 'pieces', features: JSON.stringify(['feat-1', 'feat-2', 'feat-9']), status: 'active', featured: true, seoTitle: 'Custom Printed Corrugated Boxes - Brand Packaging', description: 'Brand your shipments with our custom-printed corrugated boxes. Full color digital and offset printing available. Minimum order quantity applies.', stock: 75 },
  { id: 'prod-4', name: 'Telescoping Corrugated Box', subcategoryId: 'sub-1', images: JSON.stringify(['https://picsum.photos/seed/prod4a/600/500', 'https://picsum.photos/seed/prod4b/600/500']), basePrice: 4.50, unit: 'pieces', features: JSON.stringify(['feat-1', 'feat-2']), status: 'inactive', featured: false, seoTitle: 'Telescoping Corrugated Boxes for Adjustable Depth', description: 'Adjustable depth telescoping boxes that can accommodate items of varying heights. Perfect for artwork, documents, and awkwardly shaped products.', stock: 60 },
  { id: 'prod-5', name: 'Retail Folding Carton', subcategoryId: 'sub-2', images: JSON.stringify(['https://picsum.photos/seed/prod5a/600/500', 'https://picsum.photos/seed/prod5b/600/500']), basePrice: 0.85, unit: 'pieces', features: JSON.stringify(['feat-10', 'feat-4']), status: 'active', featured: true, seoTitle: 'Retail Folding Cartons - Product Packaging', description: 'Premium folding cartons for retail product packaging. Available in SBS and CRB board. Suitable for cosmetics, food, pharmaceuticals, and consumer goods.', stock: 180 },
  { id: 'prod-6', name: 'Gable-Top Carton', subcategoryId: 'sub-2', images: JSON.stringify(['https://picsum.photos/seed/prod6a/600/500']), basePrice: 1.15, unit: 'pieces', features: JSON.stringify(['feat-10', 'feat-4']), status: 'active', featured: false, seoTitle: 'Gable-Top Cartons for Food and Beverage Packaging', description: 'Classic gable-top cartons ideal for bakery items, juices, and other food products. Leak-resistant and food-safe certified.', stock: 120 },
  { id: 'prod-7', name: 'Luxury Rigid Box', subcategoryId: 'sub-3', images: JSON.stringify(['https://picsum.photos/seed/prod7a/600/500', 'https://picsum.photos/seed/prod7b/600/500']), basePrice: 8.50, unit: 'pieces', features: JSON.stringify(['feat-11', 'feat-12', 'feat-5']), status: 'active', featured: true, seoTitle: 'Luxury Rigid Gift Boxes - Premium Packaging', description: 'Exquisite luxury rigid boxes for high-end products. Features a sturdy chipboard base with premium wrapping paper. Perfect for jewelry, watches, and upscale gifts.', stock: 50 },
  { id: 'prod-8', name: 'Magnetic Closure Box', subcategoryId: 'sub-3', images: JSON.stringify(['https://picsum.photos/seed/prod8a/600/500']), basePrice: 12.00, unit: 'pieces', features: JSON.stringify(['feat-11', 'feat-12', 'feat-5']), status: 'active', featured: true, seoTitle: 'Magnetic Closure Rigid Boxes - Premium Gift Packaging', description: 'Premium magnetic closure rigid boxes delivering a memorable unboxing experience. Embedded neodymium magnets ensure a satisfying close.', stock: 80 },
  { id: 'prod-9', name: 'LDPE Poly Bags', subcategoryId: 'sub-4', images: JSON.stringify(['https://picsum.photos/seed/prod9a/600/500', 'https://picsum.photos/seed/prod9b/600/500']), basePrice: 0.08, unit: 'pieces', features: JSON.stringify(['feat-13', 'feat-6']), status: 'active', featured: false, seoTitle: 'LDPE Poly Bags - Clear Packaging Bags Wholesale', description: 'Clear LDPE poly bags for packaging a wide range of products. FDA-approved for food contact. Available in reclosable zip-lock and open-top styles.', stock: 200 },
  { id: 'prod-10', name: 'Anti-Static Poly Bags', subcategoryId: 'sub-4', images: JSON.stringify(['https://picsum.photos/seed/prod10a/600/500']), basePrice: 0.45, unit: 'pieces', features: JSON.stringify(['feat-13', 'feat-6']), status: 'active', featured: false, seoTitle: 'Anti-Static Poly Bags for Electronics Packaging', description: 'Pink anti-static poly bags for sensitive electronic components. Prevents electrostatic damage during storage and shipping.', stock: 175 },
  { id: 'prod-11', name: 'Kraft Stand-Up Pouch', subcategoryId: 'sub-5', images: JSON.stringify(['https://picsum.photos/seed/prod11a/600/500', 'https://picsum.photos/seed/prod11b/600/500']), basePrice: 0.65, unit: 'pieces', features: JSON.stringify(['feat-14', 'feat-7']), status: 'active', featured: true, seoTitle: 'Kraft Stand-Up Pouches - Food Safe Packaging', description: 'Eco-friendly kraft paper stand-up pouches with resealable zip-lock closure. Perfect for coffee, snacks, spices, and organic products.', stock: 160 },
  { id: 'prod-12', name: 'Clear Window Stand-Up Pouch', subcategoryId: 'sub-5', images: JSON.stringify(['https://picsum.photos/seed/prod12a/600/500']), basePrice: 0.55, unit: 'pieces', features: JSON.stringify(['feat-14', 'feat-7']), status: 'active', featured: false, seoTitle: 'Clear Window Stand-Up Pouches - Product Visibility', description: 'Stand-up pouches with a clear front window allowing product visibility. Barrier properties protect against moisture and oxygen.', stock: 140 },
  { id: 'prod-13', name: 'Kraft Paper Bags with Handles', subcategoryId: 'sub-6', images: JSON.stringify(['https://picsum.photos/seed/prod13a/600/500', 'https://picsum.photos/seed/prod13b/600/500']), basePrice: 0.75, unit: 'pieces', features: JSON.stringify(['feat-15', 'feat-16']), status: 'active', featured: false, seoTitle: 'Kraft Paper Shopping Bags with Twisted Handles', description: 'Premium kraft paper shopping bags with twisted paper handles. Available in natural brown and white. Suitable for retail, gifting, and events.', stock: 100 },
  { id: 'prod-14', name: 'Glossy Laminated Paper Bag', subcategoryId: 'sub-6', images: JSON.stringify(['https://picsum.photos/seed/prod14a/600/500']), basePrice: 1.40, unit: 'pieces', features: JSON.stringify(['feat-15', 'feat-16']), status: 'inactive', featured: false, seoTitle: 'Glossy Laminated Paper Bags - Premium Retail Packaging', description: 'High-gloss laminated paper bags for luxury retail presentation. Robust rope handles and reinforced base. Ideal for fashion, cosmetics, and specialty retail.', stock: 90 },
  { id: 'prod-15', name: 'Custom Product Labels', subcategoryId: 'sub-7', images: JSON.stringify(['https://picsum.photos/seed/prod15a/600/500', 'https://picsum.photos/seed/prod15b/600/500']), basePrice: 0.12, unit: 'pieces', features: JSON.stringify(['feat-17', 'feat-8']), status: 'active', featured: true, seoTitle: 'Custom Product Labels - Full Color Printing', description: 'Full-color custom product labels printed on premium label stock. Waterproof and smudge-resistant options available. Compatible with all standard label applicators.', stock: 200 },
  { id: 'prod-16', name: 'Thermal Barcode Labels', subcategoryId: 'sub-8', images: JSON.stringify(['https://picsum.photos/seed/prod16a/600/500']), basePrice: 0.03, unit: 'pieces', features: JSON.stringify(['feat-18']), status: 'active', featured: false, seoTitle: 'Thermal Barcode Labels - Direct Thermal & Thermal Transfer', description: 'High-quality thermal barcode labels compatible with all major thermal label printers. Available in direct thermal and thermal transfer varieties.', stock: 175 },
  { id: 'prod-17', name: 'BOPP Packing Tape', subcategoryId: 'sub-9', images: JSON.stringify(['https://picsum.photos/seed/prod17a/600/500', 'https://picsum.photos/seed/prod17b/600/500']), basePrice: 1.80, unit: 'rolls', features: JSON.stringify(['feat-19']), status: 'active', featured: false, seoTitle: 'BOPP Packing Tape - Clear Sealing Tape Wholesale', description: 'Industrial-grade BOPP clear packing tape with strong acrylic adhesive. 48mm x 100m per roll. Excellent adhesion to corrugated, cardboard, and plastic surfaces.', stock: 130 },
  { id: 'prod-18', name: 'Double-Sided Foam Tape', subcategoryId: 'sub-10', images: JSON.stringify(['https://picsum.photos/seed/prod18a/600/500']), basePrice: 3.20, unit: 'rolls', features: JSON.stringify(['feat-20']), status: 'active', featured: false, seoTitle: 'Double-Sided Foam Tape for Mounting and Bonding', description: 'High-performance double-sided foam tape with strong adhesive on both sides. Ideal for mounting, bonding, and sealing applications in manufacturing and retail.', stock: 85 },
  { id: 'prod-19', name: 'Large Bubble Wrap Roll', subcategoryId: 'sub-11', images: JSON.stringify(['https://picsum.photos/seed/prod19a/600/500', 'https://picsum.photos/seed/prod19b/600/500']), basePrice: 18.50, unit: 'rolls', features: JSON.stringify(['feat-21']), status: 'active', featured: true, seoTitle: 'Large Bubble Wrap Rolls for Fragile Item Protection', description: 'Premium bubble wrap rolls with large 25mm bubbles for superior cushioning of fragile items. Lightweight and cost-effective protection for shipping and storage.', stock: 70 },
  { id: 'prod-20', name: 'Custom Foam Insert', subcategoryId: 'sub-12', images: JSON.stringify(['https://picsum.photos/seed/prod20a/600/500']), basePrice: 5.00, unit: 'pieces', features: JSON.stringify(['feat-22', 'feat-23']), status: 'active', featured: false, seoTitle: 'Custom Foam Inserts for Product Protection', description: 'CNC-cut custom foam inserts precisely fitted to your product dimensions. Available in polyethylene, polyurethane, and EVA foam. Provides excellent shock absorption.', stock: 110 },
];

const features = [
  { id: 'feat-1', name: 'Size', type: 'select', affectsPrice: true, subcategoryId: 'sub-1', options: JSON.stringify([{ id: 'opt-1-1', label: 'Small (up to 20cm)', priceModifier: 0 }, { id: 'opt-1-2', label: 'Medium (20-40cm)', priceModifier: 0.50 }, { id: 'opt-1-3', label: 'Large (40-60cm)', priceModifier: 1.20 }, { id: 'opt-1-4', label: 'Extra Large (60cm+)', priceModifier: 2.50 }]) },
  { id: 'feat-2', name: 'Color', type: 'select', affectsPrice: true, subcategoryId: 'sub-1', options: JSON.stringify([{ id: 'opt-2-1', label: 'Natural/Unprinted', priceModifier: 0 }, { id: 'opt-2-2', label: 'White', priceModifier: 0.20 }, { id: 'opt-2-3', label: 'Black', priceModifier: 0.30 }, { id: 'opt-2-4', label: 'Custom Color', priceModifier: 0.80 }]) },
  { id: 'feat-3', name: 'Wall Thickness', type: 'select', affectsPrice: true, subcategoryId: 'sub-1', options: JSON.stringify([{ id: 'opt-3-1', label: 'Single Wall', priceModifier: 0 }, { id: 'opt-3-2', label: 'Double Wall', priceModifier: 0.60 }, { id: 'opt-3-3', label: 'Triple Wall', priceModifier: 1.50 }]) },
  { id: 'feat-4', name: 'Printing', type: 'select', affectsPrice: true, subcategoryId: 'sub-2', options: JSON.stringify([{ id: 'opt-4-1', label: 'No Printing', priceModifier: 0 }, { id: 'opt-4-2', label: '1-Color Print', priceModifier: 0.35 }, { id: 'opt-4-3', label: '4-Color Print', priceModifier: 0.90 }, { id: 'opt-4-4', label: 'Full Custom Design', priceModifier: 1.80 }]) },
  { id: 'feat-5', name: 'Finish', type: 'multiselect', affectsPrice: true, subcategoryId: 'sub-3', options: JSON.stringify([{ id: 'opt-5-1', label: 'Matte Lamination', priceModifier: 0.40 }, { id: 'opt-5-2', label: 'Gloss Lamination', priceModifier: 0.35 }, { id: 'opt-5-3', label: 'UV Coating', priceModifier: 0.55 }, { id: 'opt-5-4', label: 'Embossing', priceModifier: 0.70 }, { id: 'opt-5-5', label: 'Foil Stamping', priceModifier: 0.90 }]) },
  { id: 'feat-6', name: 'Material', type: 'select', affectsPrice: true, subcategoryId: 'sub-4', options: JSON.stringify([{ id: 'opt-6-1', label: 'Standard', priceModifier: 0 }, { id: 'opt-6-2', label: 'Recycled', priceModifier: 0.10 }, { id: 'opt-6-3', label: 'Biodegradable', priceModifier: 0.25 }, { id: 'opt-6-4', label: 'Premium', priceModifier: 0.50 }]) },
  { id: 'feat-7', name: 'Closure Type', type: 'select', affectsPrice: false, subcategoryId: 'sub-5', options: JSON.stringify([{ id: 'opt-7-1', label: 'Zip-Lock', priceModifier: 0 }, { id: 'opt-7-2', label: 'Heat Seal', priceModifier: 0 }, { id: 'opt-7-3', label: 'Twist Tie', priceModifier: 0 }, { id: 'opt-7-4', label: 'Velcro', priceModifier: 0.15 }]) },
  { id: 'feat-8', name: 'Label Stock', type: 'select', affectsPrice: true, subcategoryId: 'sub-7', options: JSON.stringify([{ id: 'opt-8-1', label: 'Paper', priceModifier: 0 }, { id: 'opt-8-2', label: 'Polypropylene', priceModifier: 0.05 }, { id: 'opt-8-3', label: 'Polyester', priceModifier: 0.08 }, { id: 'opt-8-4', label: 'Vinyl', priceModifier: 0.12 }]) },
  // Duplicate features for other subcategories
  { id: 'feat-9', name: 'Printing', type: 'select', affectsPrice: true, subcategoryId: 'sub-1', options: JSON.stringify([{ id: 'opt-9-1', label: 'No Printing', priceModifier: 0 }, { id: 'opt-9-2', label: '1-Color Print', priceModifier: 0.35 }, { id: 'opt-9-3', label: '4-Color Print', priceModifier: 0.90 }, { id: 'opt-9-4', label: 'Full Custom Design', priceModifier: 1.80 }]) },
  { id: 'feat-10', name: 'Color', type: 'select', affectsPrice: true, subcategoryId: 'sub-2', options: JSON.stringify([{ id: 'opt-10-1', label: 'Natural/Unprinted', priceModifier: 0 }, { id: 'opt-10-2', label: 'White', priceModifier: 0.20 }, { id: 'opt-10-3', label: 'Custom Color', priceModifier: 0.80 }]) },
  { id: 'feat-11', name: 'Color', type: 'select', affectsPrice: true, subcategoryId: 'sub-3', options: JSON.stringify([{ id: 'opt-11-1', label: 'White', priceModifier: 0 }, { id: 'opt-11-2', label: 'Black', priceModifier: 0.30 }, { id: 'opt-11-3', label: 'Custom Color', priceModifier: 0.80 }]) },
  { id: 'feat-12', name: 'Printing', type: 'select', affectsPrice: true, subcategoryId: 'sub-3', options: JSON.stringify([{ id: 'opt-12-1', label: 'No Printing', priceModifier: 0 }, { id: 'opt-12-2', label: '1-Color Print', priceModifier: 0.35 }, { id: 'opt-12-3', label: 'Full Custom Design', priceModifier: 1.80 }]) },
  { id: 'feat-13', name: 'Size', type: 'select', affectsPrice: true, subcategoryId: 'sub-4', options: JSON.stringify([{ id: 'opt-13-1', label: 'Small (15x20cm)', priceModifier: 0 }, { id: 'opt-13-2', label: 'Medium (25x35cm)', priceModifier: 0.03 }, { id: 'opt-13-3', label: 'Large (40x50cm)', priceModifier: 0.06 }]) },
  { id: 'feat-14', name: 'Material', type: 'select', affectsPrice: true, subcategoryId: 'sub-5', options: JSON.stringify([{ id: 'opt-14-1', label: 'Standard', priceModifier: 0 }, { id: 'opt-14-2', label: 'Kraft', priceModifier: 0.10 }, { id: 'opt-14-3', label: 'Biodegradable', priceModifier: 0.20 }]) },
  { id: 'feat-15', name: 'Printing', type: 'select', affectsPrice: true, subcategoryId: 'sub-6', options: JSON.stringify([{ id: 'opt-15-1', label: 'No Printing', priceModifier: 0 }, { id: 'opt-15-2', label: '1-Color Print', priceModifier: 0.25 }, { id: 'opt-15-3', label: 'Full Color', priceModifier: 0.60 }]) },
  { id: 'feat-16', name: 'Closure Type', type: 'select', affectsPrice: false, subcategoryId: 'sub-6', options: JSON.stringify([{ id: 'opt-16-1', label: 'Open Top', priceModifier: 0 }, { id: 'opt-16-2', label: 'Twisted Handle', priceModifier: 0 }, { id: 'opt-16-3', label: 'Ribbon Handle', priceModifier: 0.15 }]) },
  { id: 'feat-17', name: 'Printing', type: 'select', affectsPrice: true, subcategoryId: 'sub-7', options: JSON.stringify([{ id: 'opt-17-1', label: '1-Color Print', priceModifier: 0 }, { id: 'opt-17-2', label: '4-Color Print', priceModifier: 0.05 }, { id: 'opt-17-3', label: 'Full Custom Design', priceModifier: 0.10 }]) },
  { id: 'feat-18', name: 'Label Stock', type: 'select', affectsPrice: true, subcategoryId: 'sub-8', options: JSON.stringify([{ id: 'opt-18-1', label: 'Direct Thermal', priceModifier: 0 }, { id: 'opt-18-2', label: 'Thermal Transfer', priceModifier: 0.02 }]) },
  { id: 'feat-19', name: 'Material', type: 'select', affectsPrice: true, subcategoryId: 'sub-9', options: JSON.stringify([{ id: 'opt-19-1', label: 'Standard BOPP', priceModifier: 0 }, { id: 'opt-19-2', label: 'Heavy Duty', priceModifier: 0.40 }]) },
  { id: 'feat-20', name: 'Material', type: 'select', affectsPrice: true, subcategoryId: 'sub-10', options: JSON.stringify([{ id: 'opt-20-1', label: 'Acrylic Foam', priceModifier: 0 }, { id: 'opt-20-2', label: 'PE Foam', priceModifier: 0.30 }]) },
  { id: 'feat-21', name: 'Size', type: 'select', affectsPrice: true, subcategoryId: 'sub-11', options: JSON.stringify([{ id: 'opt-21-1', label: 'Small Roll (5m)', priceModifier: 0 }, { id: 'opt-21-2', label: 'Large Roll (50m)', priceModifier: 8.00 }]) },
  { id: 'feat-22', name: 'Size', type: 'select', affectsPrice: true, subcategoryId: 'sub-12', options: JSON.stringify([{ id: 'opt-22-1', label: 'Small Insert', priceModifier: 0 }, { id: 'opt-22-2', label: 'Medium Insert', priceModifier: 1.50 }, { id: 'opt-22-3', label: 'Large Insert', priceModifier: 3.00 }]) },
  { id: 'feat-23', name: 'Finish', type: 'multiselect', affectsPrice: true, subcategoryId: 'sub-12', options: JSON.stringify([{ id: 'opt-23-1', label: 'Convoluted (Egg Crate)', priceModifier: 0.50 }, { id: 'opt-23-2', label: 'Charcoal Infused', priceModifier: 1.00 }]) },
];

async function seed() {
  try {
    // Clear existing data (child tables first to respect foreign key constraints)
    await prisma.invoice.deleteMany({});
    await prisma.orderStatusHistory.deleteMany({});
    await prisma.orderItem.deleteMany({});
    await prisma.order.deleteMany({});
    await prisma.cartItem.deleteMany({});
    await prisma.cartSession.deleteMany({});
    await prisma.review.deleteMany({});
    await prisma.wishlistItem.deleteMany({});
    await prisma.address.deleteMany({});
    await prisma.refreshToken.deleteMany({});
    await prisma.socialAccount.deleteMany({});
    await prisma.bulkPricingTier.deleteMany({});
    await prisma.productImage.deleteMany({});
    await prisma.productFeature.deleteMany({});
    await prisma.featureOption.deleteMany({});
    await prisma.visitorEvent.deleteMany({});
    await prisma.offer.deleteMany({});
    await prisma.product.deleteMany({});
    await prisma.feature.deleteMany({});
    await prisma.subcategory.deleteMany({});
    await prisma.category.deleteMany({});
    await prisma.unit.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.taxConfig.deleteMany({});
    await prisma.shippingConfig.deleteMany({});
    // Note: StoreSettings is cleared via upsert below (preserves custom settings)
    console.log('Cleared existing data');

    await prisma.category.createMany({ data: categories });
    console.log(`Inserted ${categories.length} categories`);

    await prisma.subcategory.createMany({ data: subcategories });
    console.log(`Inserted ${subcategories.length} subcategories`);

    // Subcategory → HSN + GST mapping (industry defaults for Indian packaging trade).
    // 4819 = cartons/boxes of paper, 3923 = plastic packaging articles,
    // 4821 = paper labels, 3919 = self-adhesive tapes, 3926 = articles of plastics.
    const HSN_BY_SUB = {
      'sub-1':  { hsnCode: '4819', gstRate: 18 }, // Corrugated Boxes
      'sub-2':  { hsnCode: '4819', gstRate: 18 }, // Folding Cartons
      'sub-3':  { hsnCode: '4819', gstRate: 18 }, // Rigid Boxes
      'sub-4':  { hsnCode: '3923', gstRate: 18 }, // Poly Bags
      'sub-5':  { hsnCode: '3923', gstRate: 18 }, // Stand-Up Pouches
      'sub-6':  { hsnCode: '4819', gstRate: 18 }, // Paper Bags
      'sub-7':  { hsnCode: '4821', gstRate: 18 }, // Product Labels
      'sub-8':  { hsnCode: '4821', gstRate: 18 }, // Barcode Labels
      'sub-9':  { hsnCode: '3919', gstRate: 18 }, // Packing Tapes
      'sub-10': { hsnCode: '3919', gstRate: 18 }, // Double-Sided Tapes
      'sub-11': { hsnCode: '3923', gstRate: 18 }, // Bubble Wrap
      'sub-12': { hsnCode: '3926', gstRate: 18 }, // Foam Packaging
    };
    const productsWithTax = products.map(p => ({
      ...p,
      hsnCode: HSN_BY_SUB[p.subcategoryId]?.hsnCode || '',
      gstRate: HSN_BY_SUB[p.subcategoryId]?.gstRate ?? 18,
    }));
    await prisma.product.createMany({ data: productsWithTax });
    console.log(`Inserted ${productsWithTax.length} products (with HSN + 18% GST)`);

    await prisma.feature.createMany({ data: features });
    console.log(`Inserted ${features.length} features`);

    // Create ProductFeature junction records from product feature arrays
    const productFeatureRecords = [];
    for (const prod of products) {
      const featureIds = JSON.parse(prod.features);
      featureIds.forEach((fId, idx) => {
        productFeatureRecords.push({
          productId: prod.id,
          featureId: fId,
          order: idx,
          required: idx === 0,
          options: '[]',
        });
      });
    }
    // Demo: per-product custom options on prod-1's Size feature
    const customIdx = productFeatureRecords.findIndex(pf => pf.productId === 'prod-1' && pf.featureId === 'feat-1');
    if (customIdx >= 0) {
      productFeatureRecords[customIdx].options = JSON.stringify([
        { id: 'opt-c1-1', label: 'Standard (30x30x30cm)', priceModifier: 0 },
        { id: 'opt-c1-2', label: 'Large (50x50x50cm)', priceModifier: 1.00 },
        { id: 'opt-c1-3', label: 'XL (70x70x70cm)', priceModifier: 2.00 },
      ]);
    }
    await prisma.productFeature.createMany({ data: productFeatureRecords });
    console.log(`Inserted ${productFeatureRecords.length} product-feature records`);

    const defaultUnits = ['pieces', 'kg', 'meters', 'rolls', 'boxes'];
    await prisma.unit.createMany({ data: defaultUnits.map(name => ({ name })) });
    console.log(`Inserted ${defaultUnits.length} units`);

    const hashedPassword = await bcrypt.hash('password123', 10);
    const users = rawUsers.map((u) => ({ ...u, password: hashedPassword, emailVerified: true }));
    await prisma.user.createMany({ data: users });
    console.log(`Inserted ${users.length} users (default password: password123)`);

    // Seed demo addresses for the customer account so E2E tests have a stable starting point.
    // One Gujarat (intra-state → CGST+SGST) and one Maharashtra (inter-state → IGST).
    await prisma.address.createMany({
      data: [
        {
          id: 'addr-customer-guj',
          userId: 'usr-11',
          label: 'Home - Gujarat',
          line1: '12 Satellite Road',
          line2: 'Near Jodhpur Cross Roads',
          city: 'Ahmedabad',
          state: 'Gujarat',
          pincode: '380015',
          country: 'IN',
          isDefault: true,
          companyName: 'Demo Traders Pvt Ltd',
          gstin: '24AAACD1234F1Z5',
        },
        {
          id: 'addr-customer-mh',
          userId: 'usr-11',
          label: 'Office - Maharashtra',
          line1: '45 Andheri West',
          line2: 'Veera Desai Road',
          city: 'Mumbai',
          state: 'Maharashtra',
          pincode: '400053',
          country: 'IN',
          isDefault: false,
          companyName: 'Demo Traders Pvt Ltd',
          gstin: '27AAACD1234F1Z5',
        },
      ],
    });
    console.log('Inserted 2 demo addresses for customer@packcatalog.com');

    // Seed default StoreSettings so tax/shipping services have valid seller state.
    // The update branch explicitly overwrites seller state + seller address so the
    // seed is authoritative when re-run against an existing DB (e.g. for E2E tests).
    await prisma.storeSettings.upsert({
      where: { id: 'default' },
      update: {
        sellerState: 'Gujarat',
        sellerStateCode: '24',
        gstin: '24AAAAA0000A1Z5',
        addressLine1: 'Prahlad Nagar Road',
        addressLine2: 'SG Highway',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380015',
        heroButtonLink: '/category/boxes-cartons',
        ctaButtonLink: '/category/boxes-cartons',
      },
      create: {
        id: 'default',
        companyName: 'PackCatalog',
        sellerState: 'Gujarat',
        sellerStateCode: '24',
        gstin: '24AAAAA0000A1Z5',
        addressLine1: 'Prahlad Nagar Road',
        addressLine2: 'SG Highway',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380015',
        phone: '+91 79 1234 5678',
        email: 'info@packcatalog.com',
        website: 'https://packcatalog.com',
        tagline: 'B2B Packaging Solutions',
        description: 'Your one-stop shop for all packaging needs.',
        heroBadge: 'Premium B2B Packaging',
        heroTitle: 'Quality Packaging Solutions for Every Business',
        heroSubtitle: 'Boxes, bags, labels, tapes, and protective packaging — all in one place.',
        heroButtonText: 'Browse Products',
        heroButtonLink: '/category/boxes-cartons',
        ctaTitle: 'Ready to order?',
        ctaSubtitle: 'Get premium packaging delivered to your doorstep.',
        ctaButtonText: 'Shop Now',
        ctaButtonLink: '/category/boxes-cartons',
      },
    });
    console.log('Inserted default StoreSettings');

    // Seed default TaxConfig (18% GST site-wide).
    // Default HSN '4819' = cartons/boxes — the most common category here.
    // The taxService uses this HSN as a fallback when a product leaves hsnCode blank.
    await prisma.taxConfig.createMany({
      data: [
        {
          id: 'tax-1',
          label: 'Corrugated Boxes 18%',
          gstRate: 18,
          hsnCode: '4819',
          isDefault: true,
        },
        {
          id: 'tax-2',
          label: 'Plastic Packaging 18%',
          gstRate: 18,
          hsnCode: '3923',
          isDefault: false,
        },
        {
          id: 'tax-3',
          label: 'Paper Labels 18%',
          gstRate: 18,
          hsnCode: '4821',
          isDefault: false,
        },
        {
          id: 'tax-4',
          label: 'Adhesive Tapes 18%',
          gstRate: 18,
          hsnCode: '3919',
          isDefault: false,
        },
        {
          id: 'tax-5',
          label: 'Foam / Plastic Articles 18%',
          gstRate: 18,
          hsnCode: '3926',
          isDefault: false,
        },
      ],
    });
    console.log('Inserted 5 TaxConfig rules (default: Corrugated Boxes 18% @ HSN 4819)');

    // Seed default ShippingConfig (flat ₹50, free above ₹500)
    await prisma.shippingConfig.createMany({
      data: [
        {
          id: 'ship-1',
          label: 'Standard Shipping',
          type: 'flat',
          flatRate: 50,
          perSlabRate: 0,
          freeThreshold: 500,
          isActive: true,
        },
        {
          id: 'ship-2',
          label: 'Weight-Based Shipping',
          type: 'weight',
          flatRate: 0,
          perSlabRate: 30,
          freeThreshold: 1000,
          isActive: false,
        },
      ],
    });
    console.log('Inserted 2 ShippingConfig rules (default: flat ₹50, free above ₹500)');

    console.log('Seed complete!');
  } catch (err) {
    console.error('Seed error:', err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

seed();
