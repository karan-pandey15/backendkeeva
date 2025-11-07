const { randomUUID } = require('crypto');
const Product = require('../models/Product');
const cloudinary = require('../config/cloudinary');

// Helper function to upload buffer to Cloudinary
function uploadBufferToCloudinary(buffer, filename) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: 'products' },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    stream.end(buffer);
  });
}

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function parseJsonValue(value, fieldName) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    return JSON.parse(trimmed);
  } catch (err) {
    throw createHttpError(400, `Invalid JSON in ${fieldName}`);
  }
}

function parseJsonOptional(value, fieldName) {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'object') return value;
  return parseJsonValue(value, fieldName);
}

function parseNumberField(fieldName, ...values) {
  for (const value of values) {
    if (value === undefined || value === null || value === '') continue;
    const numberValue = Number(value);
    if (Number.isNaN(numberValue)) {
      throw createHttpError(400, `Invalid number for ${fieldName}`);
    }
    return numberValue;
  }
  return undefined;
}

function parseBooleanField(fieldName, ...values) {
  for (const value of values) {
    if (value === undefined || value === null || value === '') continue;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
      if (['false', '0', 'no', 'off'].includes(normalized)) return false;
    }
    throw createHttpError(400, `Invalid boolean for ${fieldName}`);
  }
  return undefined;
}

function parseDateField(fieldName, value) {
  if (value === undefined || value === null || value === '') return undefined;
  const dateValue = new Date(value);
  if (Number.isNaN(dateValue.getTime())) {
    throw createHttpError(400, `Invalid date for ${fieldName}`);
  }
  return dateValue;
}

function normalizeTags(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .map(v => (v === undefined || v === null ? '' : String(v).trim()))
      .filter(Boolean);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map(part => part.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeKeys(body) {
  const normalized = {};
  for (const [key, value] of Object.entries(body || {})) {
    if (key.includes('[')) {
      const formatted = key
        .replace(/\]/g, '')
        .replace(/\[/g, '.')
        .replace(/\.\./g, '.')
        .replace(/^\./, '')
        .replace(/\.$/, '');
      normalized[formatted] = value;
    } else {
      normalized[key] = value;
    }
  }
  return normalized;
}

function buildRequestPayload(body) {
  const merged = { ...normalizeKeys(body) };
  if (typeof merged.product === 'string' && merged.product.trim()) {
    const parsedProduct = parseJsonValue(merged.product, 'product');
    delete merged.product;
    if (parsedProduct && typeof parsedProduct === 'object') {
      Object.assign(merged, parsedProduct);
    }
  }
  if (merged.product && typeof merged.product === 'object') {
    Object.assign(merged, merged.product);
    delete merged.product;
  }
  return merged;
}

function getNestedValue(source, key) {
  if (!key) return undefined;
  if (Object.prototype.hasOwnProperty.call(source, key)) return source[key];
  if (!key.includes('.')) return source ? source[key] : undefined;
  const parts = key.split('.');
  let current = source;
  for (const part of parts) {
    if (current === undefined || current === null) return undefined;
    if (!Object.prototype.hasOwnProperty.call(current, part)) return undefined;
    current = current[part];
  }
  return current;
}

function resolveFirstValue(payload, keys = []) {
  for (const key of keys) {
    const value = getNestedValue(payload, key);
    if (value !== undefined && value !== null && value !== '') {
      return value;
    }
  }
  return undefined;
}

async function resolveProductId(candidate) {
  const normalized = candidate === undefined || candidate === null ? '' : String(candidate).trim();
  if (normalized) {
    const duplicate = await Product.exists({ id: normalized });
    
  }
  let generated;
  do {
    generated = randomUUID();
  } while (await Product.exists({ id: generated }));
  return generated;
}

function ensureRequiredString(fieldName, value) {
  if (value === undefined || value === null) {
    throw createHttpError(400, `${fieldName} is required`);
  }
  const stringValue = typeof value === 'string' ? value : String(value);
  const trimmed = stringValue.trim();
  if (!trimmed) {
    throw createHttpError(400, `${fieldName} is required`);
  }
  return trimmed;
}

// CREATE PRODUCT
exports.createProduct = async (req, res) => {
  try {
    const files = req.files || [];
    // if (files.length < 1) {
    //   throw createHttpError(400, 'At least 1 image required');
    // }
    if (files.length > 5) {
      throw createHttpError(400, 'Max 5 images allowed');
    }

    const payload = buildRequestPayload(req.body || {});
    const uploads = [];
    for (const file of files) {
      const result = await uploadBufferToCloudinary(file.buffer, file.originalname);
      uploads.push({ url: result.secure_url, public_id: result.public_id });
    }

    const idCandidate = resolveFirstValue(payload, ['id', 'product.id', 'product_id', 'productId', 'sku', 'SKU', 'code']);
    const nameCandidate = resolveFirstValue(payload, ['name', 'product.name', 'title']);
    const descriptionCandidate = resolveFirstValue(payload, ['description', 'product.description', 'details']);
    const categoryCandidate = resolveFirstValue(payload, [
      'category',
      'product.category',
      'category_name',
      'categoryName'
    ]);
    const subCategoryCandidate = resolveFirstValue(payload, ['sub_category', 'product.sub_category', 'subCategory']);
    const brandCandidate = resolveFirstValue(payload, ['brand', 'product.brand']);
    const tagsCandidate = resolveFirstValue(payload, ['tags', 'product.tags', 'tag_list', 'tagList']);
    const statusCandidate = resolveFirstValue(payload, ['status', 'product.status']);

    const priceSource = typeof payload.price === 'object' && payload.price !== null ? payload.price : {};
    const quantitySource = typeof payload.quantity_info === 'object' && payload.quantity_info !== null ? payload.quantity_info : {};
    const inventorySource = typeof payload.inventory === 'object' && payload.inventory !== null ? payload.inventory : {};
    const ratingsSource = typeof payload.ratings === 'object' && payload.ratings !== null ? payload.ratings : {};
    const vendorSource = typeof payload.vendor === 'object' && payload.vendor !== null ? payload.vendor : {};

    const vendorIdCandidate = resolveFirstValue(payload, [
      'vendor.vendor_id',
      'vendor_id',
      'vendor.id',
      'vendorId'
    ]) ?? vendorSource.vendor_id ?? vendorSource.id;
    const vendorNameCandidate = resolveFirstValue(payload, [
      'vendor.vendor_name',
      'vendor_name',
      'vendor.name',
      'vendorName'
    ]) ?? vendorSource.vendor_name ?? vendorSource.name;

    const resolvedId = await resolveProductId(idCandidate);

    const productData = {
      id: resolvedId,
      name: ensureRequiredString('name', nameCandidate),
      description: ensureRequiredString('description', descriptionCandidate),
      category: ensureRequiredString('category', categoryCandidate),
      sub_category: subCategoryCandidate || undefined,
      brand: brandCandidate || undefined,
      images: uploads,
      price: {
        mrp: parseNumberField('price.mrp', payload['price.mrp'], priceSource.mrp),
        selling_price: parseNumberField('price.selling_price', payload['price.selling_price'], priceSource.selling_price),
        discount_percent:
          parseNumberField('price.discount_percent', payload['price.discount_percent'], priceSource.discount_percent) ?? 0,
      },
      quantity_info: {
        unit: ensureRequiredString('quantity_info.unit', payload['quantity_info.unit'] ?? quantitySource.unit),
        size: parseNumberField('quantity_info.size', payload['quantity_info.size'], quantitySource.size),
      },
      inventory: {
        stock_available: parseBooleanField(
          'inventory.stock_available',
          payload['inventory.stock_available'],
          inventorySource.stock_available
        ),
        stock_quantity: parseNumberField(
          'inventory.stock_quantity',
          payload['inventory.stock_quantity'],
          inventorySource.stock_quantity
        ),
      },
      tags: normalizeTags(tagsCandidate ?? payload.tags ?? payload.tag_list ?? payload.tagList),
      vendor: {
        vendor_id: ensureRequiredString('vendor.vendor_id', vendorIdCandidate),
        vendor_name: ensureRequiredString('vendor.vendor_name', vendorNameCandidate),
      },
      status: statusCandidate || 'active',
      last_updated: new Date(),
    };

    const ratings = {
      average_rating: parseNumberField(
        'ratings.average_rating',
        payload['ratings.average_rating'],
        ratingsSource.average_rating
      ),
      total_ratings: parseNumberField(
        'ratings.total_ratings',
        payload['ratings.total_ratings'],
        ratingsSource.total_ratings
      ),
    };

    if (Object.values(ratings).some(value => value !== undefined)) {
      productData.ratings = ratings;
    }

    const delivery = parseJsonOptional(payload.delivery, 'delivery');
    if (delivery !== undefined) {
      productData.delivery = delivery;
    }

    const dateAdded = parseDateField('date_added', payload.date_added);
    if (dateAdded) {
      productData.date_added = dateAdded;
    }

    if (productData.price.mrp === undefined) {
      throw createHttpError(400, 'price.mrp is required');
    }

    if (productData.price.selling_price === undefined) {
      throw createHttpError(400, 'price.selling_price is required');
    }

    if (productData.quantity_info.size === undefined) {
      throw createHttpError(400, 'quantity_info.size is required');
    }

    if (productData.inventory.stock_available === undefined) {
      throw createHttpError(400, 'inventory.stock_available is required');
    }

    if (productData.inventory.stock_quantity === undefined) {
      throw createHttpError(400, 'inventory.stock_quantity is required');
    }

    const product = await Product.create(productData);

    const preferredResponse = req.accepts(['json', 'html']);
    if (preferredResponse === 'html') {
      return res.status(201).json({ ok: true, product });
    }

    return res.status(201).json({ ok: true, product });
  } catch (err) {
    console.error(err);
    const status = err.status || 500;
    return res.status(status).json({ ok: false, message: err.message || 'Server error' });
  }
};

// READ ALL PRODUCTS
exports.getAllProducts = async (req, res) => {
  try {
    const products = await Product.find().sort({ date_added: -1 });
    res.json({ ok: true, products });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
};

exports.getProductById = async (req, res) => {
  try {
    const product = await Product.findOne({ id: req.params.id });
    if (!product) return res.status(404).json({ ok: false, message: 'Not found' });
    res.json({ ok: true, product });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
};

exports.renderAddForm = (req, res) => {
  res.status(405).json({ ok: false, message: 'Not supported' });
};

exports.renderEditForm = async (req, res) => {
  try {
    const product = await Product.findOne({ id: req.params.id });
    if (!product) return res.status(404).json({ ok: false, message: 'Not found' });
    res.json({ ok: true, product });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message });
  }
};

// UPDATE PRODUCT
exports.updateProduct = async (req, res) => {
  try {
    const product = await Product.findOne({ id: req.params.id });
    if (!product) return res.status(404).send('Not found');

    const files = req.files || [];
    if (files.length > 0) {
      if (product.images.length + files.length > 5)
        return res.status(400).send('Max 5 images allowed total');
      for (const file of files) {
        const result = await uploadBufferToCloudinary(file.buffer, file.originalname);
        product.images.push({ url: result.secure_url, public_id: result.public_id });
      }
    }

    const body = req.body;
     

    if (body.name) product.name = body.name;
    if (body.description) product.description = body.description;
    if (body.category) product.category = body.category;
    if (body.sub_category) product.sub_category = body.sub_category;
    if (body.brand) product.brand = body.brand;
    if (body['price.mrp']) product.price.mrp = Number(body['price.mrp']);
    if (body['price.selling_price']) product.price.selling_price = Number(body['price.selling_price']);
    if (body['price.discount_percent'])
      product.price.discount_percent = Number(body['price.discount_percent']);
    if (body['quantity_info.unit']) product.quantity_info.unit = body['quantity_info.unit'];
    if (body['quantity_info.size']) product.quantity_info.size = Number(body['quantity_info.size']);
    if (body['inventory.stock_available'])
      product.inventory.stock_available = body['inventory.stock_available'] === 'true';
    if (body['inventory.stock_quantity'])
      product.inventory.stock_quantity = Number(body['inventory.stock_quantity']);
    if (body.tags) product.tags = body.tags.split(',').map(t => t.trim()).filter(Boolean);
    if (body.status) product.status = body.status;
    product.last_updated = new Date();

    await product.save();
    res.redirect('/products');
  } catch (err) {
    console.error(err);
    res.status(500).send(err.message);
  }
};

// DELETE PRODUCT
exports.deleteProduct = async (req, res) => {
  try {
    const product = await Product.findOne({ id: req.params.id });
    if (!product) return res.status(404).send('Not found');

    for (const img of product.images) {
      try {
        if (img.public_id) await cloudinary.uploader.destroy(img.public_id);
      } catch (e) {
        console.warn('Failed to delete image:', img.public_id, e.message);
      }
    }

    await product.remove();
    res.redirect('/products');
  } catch (err) {
    res.status(500).send(err.message);
  }
};
