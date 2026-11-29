const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Package = require('../models/Package');
const requireAdmin = require('../middleware/requireAdmin');

function validatePackage(body = {}) {
  const title = String(body.title || '').trim();
  const category = String(body.category || '').trim();
  const description = String(body.desc || body.description || body.shortDescription || '').trim();
  const price = Number(body.price);
  const image = String(body.image || '').trim();

  if (!title) return { error: 'Service name is required.' };
  if (title.length > 120) return { error: 'Service name must be 120 characters or fewer.' };
  if (!category) return { error: 'Category is required.' };
  if (category.length > 80) return { error: 'Category must be 80 characters or fewer.' };
  if (!Number.isFinite(price) || price <= 0 || price > 1000000000) {
    return { error: 'Price must be a positive number no greater than 1,000,000,000.' };
  }
  if (!description) return { error: 'Description is required.' };
  if (description.length > 3000) return { error: 'Description must be 3,000 characters or fewer.' };
  if (image && image.length > 2048) return { error: 'Image path must be 2,048 characters or fewer.' };
  if (image && (image.startsWith('//') || (!image.startsWith('/') && !/^https?:\/\/\S+$/i.test(image)))) {
    return { error: 'Image must be a local path or an HTTP(S) URL.' };
  }
  return {
    value: {
      title,
      category,
      price,
      desc: description,
      description: String(body.description || description).trim(),
      shortDescription: String(body.shortDescription || '').trim(),
      subCategory: String(body.subCategory || '').trim(),
      keywords: Array.isArray(body.keywords) ? body.keywords.map(String).map((value) => value.trim()).filter(Boolean) : [],
      tags: Array.isArray(body.tags) ? body.tags.map(String).map((value) => value.trim()).filter(Boolean) : [],
      image,
    },
  };
}

async function findDuplicate(title, category, excludeId) {
  const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedCategory = category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return Package.findOne({
    title: new RegExp(`^${escapedTitle}$`, 'i'),
    category: new RegExp(`^${escapedCategory}$`, 'i'),
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  }).select('_id').lean();
}

const DONATION_GROUPS = {
  'Water & Iftar': ['water', 'well', 'iftar', 'zamzam', 'thirst', 'roza', 'fasting', 'drink', 'ajwa', 'dates', 'feed', 'pilgrim'],
  'Quran & Ibadah': ['quran', 'quraan', 'ibadah', 'namaz', 'prayer', 'musallah', 'tasbeeh', 'tasbih', 'imam', 'masjid', 'mosque', 'hijab', 'ihram'],
  'Orphans, Widows & Families': ['orphan', 'yateem', 'widow', 'family', 'families', 'sponsor', 'child', 'children', 'girl', 'boy', 'roza kushai', 'eid gift'],
  'Care & Comfort': ['care', 'comfort', 'blanket', 'wheelchair', 'medical', 'clothes', 'clothing', 'shelter', 'ration', 'food', 'meal', 'winter', 'summer'],
  'Sadaqah Jariya & Special': ['sadaqah', 'sadqa', 'jariya', 'special', 'eid', 'gift', 'aqiqah', 'qurbani', 'tree', 'plant', 'poor'],
};

const normalize = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/quraan/g, 'quran')
  .replace(/sadqa/g, 'sadaqah')
  .replace(/jaariya|jariah?/g, 'jariya')
  .replace(/yateem/g, 'orphan')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const flatten = (value) => {
  if (Array.isArray(value)) return value.flatMap(flatten);
  if (value && typeof value === 'object') return Object.values(value).flatMap(flatten);
  return value == null ? [] : [String(value)];
};

const searchableText = (pkg) => normalize([
  pkg.title, pkg.name, pkg.desc, pkg.description, pkg.shortDescription, pkg.summary,
  pkg.category, pkg.categoryName, pkg.type, pkg.serviceType,
  pkg.subCategory, pkg.subcategory, pkg.sub_category, pkg.group,
  pkg.keywords, pkg.tags, pkg.searchTerms, pkg.aliases,
].flatMap(flatten).join(' '));

const serviceType = (pkg) => {
  const category = normalize([pkg.category, pkg.categoryName, pkg.type, pkg.serviceType].filter(Boolean).join(' '));
  if (category.includes('umrah')) return 'umrah';
  if (category.includes('hajj')) return 'hajj';
  if (category) return 'donation';
  const title = normalize([pkg.title, pkg.name].filter(Boolean).join(' '));
  if (title.includes('umrah')) return 'umrah';
  if (title.includes('hajj')) return 'hajj';
  return 'donation';
};

const donationSubcategory = (pkg) => {
  const explicit = [
    pkg.subCategory, pkg.subcategory, pkg.sub_category, pkg.group, pkg.category, pkg.categoryName,
  ].filter(Boolean).map(normalize);
  for (const label of Object.keys(DONATION_GROUPS)) {
    if (explicit.some((value) => value === normalize(label) || value.includes(normalize(label)))) return label;
  }
  const title = normalize([pkg.title, pkg.name].filter(Boolean).join(' '));
  if (title.includes('umrah') && title.includes('poor')) return 'Sadaqah Jariya & Special';
  const titleHits = Object.entries(DONATION_GROUPS)
    .flatMap(([label, keywords]) => keywords
      .filter((keyword) => title.includes(normalize(keyword)))
      .map((keyword) => ({ label, keyword: normalize(keyword) })))
    .sort((a, b) => b.keyword.length - a.keyword.length);
  if (titleHits.length) return titleHits[0].label;
  const text = searchableText(pkg);
  for (const [label, keywords] of Object.entries(DONATION_GROUPS)) {
    if (keywords.some((keyword) => text.includes(normalize(keyword)))) return label;
  }
  return 'Sadaqah Jariya & Special';
};

const matchesCategory = (pkg, category) => {
  const selected = normalize(category);
  if (!selected || selected === 'all') return true;
  const type = serviceType(pkg);
  if (selected === 'umrah' || selected === 'umrah badal') return type === 'umrah';
  if (selected === 'hajj' || selected === 'hajj badal') return type === 'hajj';
  if (selected === 'donations' || selected === 'donation') return type === 'donation';
  const group = Object.entries(DONATION_GROUPS).find(([label]) => normalize(label) === selected);
  if (!group || type !== 'donation') return false;
  const title = normalize([pkg.title, pkg.name].filter(Boolean).join(' '));
  return group[1].some((keyword) => title.includes(normalize(keyword))) ||
    donationSubcategory(pkg) === group[0];
};

const matchesQuery = (pkg, query) => {
  const search = normalize(query);
  if (!search) return true;
  const category = [...Object.keys(DONATION_GROUPS), 'Umrah Badal', 'Hajj Badal']
    .find((label) => normalize(label) === search);
  if (category) return matchesCategory(pkg, category);
  return search.split(/\s+/).filter((term) => term && term !== 'and')
    .every((term) => searchableText(pkg).includes(term));
};

// ==========================================
// GET ALL PACKAGES
// Sponsor aur Admin dono ke liye
// ==========================================
router.get('/all', async (req, res) => {
  try {
    const packages = await Package.find().sort({ createdAt: -1 }).lean();
    const filtered = packages.filter((pkg) =>
      matchesQuery(pkg, req.query.q) && matchesCategory(pkg, req.query.category)
    );

    res.status(200).json(filtered);
  } catch (error) {
    console.error('Error fetching packages:', error);
    res.status(500).json({
      message: 'Error fetching packages'
    });
  }
});

// ==========================================
// GET SINGLE PACKAGE BY ID
// Checkout page ke liye
// ==========================================
router.get('/:id', async (req, res) => {
  if (!Package.db.base.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({
      message: 'Package not found'
    });
  }

  try {
    const packageItem = await Package.findById(req.params.id);

    if (!packageItem) {
      return res.status(404).json({
        message: 'Package not found'
      });
    }

    res.status(200).json(packageItem);
  } catch (error) {
    console.error('Error fetching package by ID:', error);

    res.status(500).json({
      message: 'Error fetching package'
    });
  }
});

// ==========================================
// ADD PACKAGE
// Admin ke liye
// ==========================================
router.post('/add', requireAdmin, async (req, res) => {
  try {
    const validated = validatePackage(req.body);
    if (validated.error) return res.status(400).json({ message: validated.error });
    if (await findDuplicate(validated.value.title, validated.value.category)) {
      return res.status(409).json({ message: 'A service with this name already exists in this category.' });
    }

    const newPackage = new Package(validated.value);

    await newPackage.save();

    res.status(201).json({
      message: 'Package added successfully!',
      package: newPackage
    });
  } catch (error) {
    console.error('Error adding package:', error);

    res.status(500).json({
      message: 'Error adding package'
    });
  }
});

// ==========================================
// DELETE PACKAGE
// Admin ke liye
// ==========================================
router.delete('/delete/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'Package not found' });
  }
  try {
    const deletedPackage = await Package.findByIdAndDelete(
      req.params.id
    );

    if (!deletedPackage) {
      return res.status(404).json({
        message: 'Package not found'
      });
    }

    res.status(200).json({
      message: 'Package deleted successfully!'
    });
  } catch (error) {
    console.error('Error deleting package:', error);

    res.status(500).json({
      message: 'Error deleting package'
    });
  }
});

// ==========================================
// UPDATE PACKAGE
// Admin ke liye
// ==========================================
router.put('/update/:id', requireAdmin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ message: 'Package not found' });
  }
  try {
    const validated = validatePackage(req.body);
    if (validated.error) return res.status(400).json({ message: validated.error });
    if (await findDuplicate(validated.value.title, validated.value.category, req.params.id)) {
      return res.status(409).json({ message: 'A service with this name already exists in this category.' });
    }

    const updatedPackage = await Package.findByIdAndUpdate(
      req.params.id,
      validated.value,
      {
        new: true,
        runValidators: true
      }
    );

    if (!updatedPackage) {
      return res.status(404).json({
        message: 'Package not found'
      });
    }

    res.status(200).json({
      message: 'Package updated successfully',
      package: updatedPackage
    });
  } catch (error) {
    console.error('Error updating package:', error);

    res.status(500).json({
      message: 'Error updating package'
    });
  }
});

module.exports = router;