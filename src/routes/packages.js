const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');

// 数据文件路径
const packagesFilePath = path.join(__dirname, '../../data/packages.json');
const servicesFilePath = path.join(__dirname, '../../data/services.json');

// 读取套餐数据
async function readPackages() {
  try {
    const data = await fs.readFile(packagesFilePath, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading packages:', error);
    return [];
  }
}

// 读取服务数据
async function readServices() {
  try {
    const data = await fs.readFile(servicesFilePath, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading services:', error);
    return [];
  }
}

// 保存套餐数据
async function savePackages(packages) {
  try {
    await fs.writeFile(packagesFilePath, JSON.stringify(packages, null, 2), 'utf-8');
    return true;
  } catch (error) {
    console.error('Error saving packages:', error);
    return false;
  }
}

/**
 * GET /api/packages
 * 获取所有套餐
 */
router.get('/', async (req, res) => {
  try {
    const packages = await readPackages();
    res.json({
      success: true,
      data: packages,
      total: packages.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/packages/:id
 * 获取单个套餐（含服务详情）
 */
router.get('/:id', async (req, res) => {
  try {
    const packages = await readPackages();
    const services = await readServices();
    const pkg = packages.find(p => p.id === req.params.id);

    if (!pkg) {
      return res.status(404).json({
        success: false,
        error: 'Package not found'
      });
    }

    // 获取服务详情
    const serviceDetails = [];
    const serviceMap = new Map(services.map(s => [s.id, s]));

    pkg.services.forEach(svc => {
      const service = serviceMap.get(svc.serviceId);
      if (service) {
        serviceDetails.push({
          ...service,
          quantity: svc.quantity,
          subtotalUSD: service.priceUSD * svc.quantity
        });
      }
    });

    res.json({
      success: true,
      data: {
        ...pkg,
        serviceDetails
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/packages/category/:category
 * 按类别获取套餐
 */
router.get('/category/:category', async (req, res) => {
  try {
    const packages = await readPackages();
    const filtered = packages.filter(p => p.category === req.params.category);

    res.json({
      success: true,
      data: filtered,
      total: filtered.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/packages/calculate
 * 计算套餐价格（含支持级别）
 */
router.post('/calculate', async (req, res) => {
  try {
    const { packageId, supportLevel, city } = req.body;

    if (!packageId) {
      return res.status(400).json({
        success: false,
        error: 'packageId is required'
      });
    }

    const packages = await readPackages();
    const services = await readServices();
    const pkg = packages.find(p => p.id === packageId);

    if (!pkg) {
      return res.status(404).json({
        success: false,
        error: 'Package not found'
      });
    }

    const cityMultipliers = {
      shanghai: 1.0,
      beijing: 1.0,
      shenzhen: 0.95,
      guangzhou: 0.90,
      hangzhou: 0.85,
      chengdu: 0.80,
      sanya: 0.85
    };

    const cityMultiplier = city ? (cityMultipliers[city.toLowerCase()] || 1.0) : 1.0;
    const supportConfig = pkg.supportLevels[supportLevel || 'basic'];

    let totalUSD = pkg.basePriceUSD;
    const breakdown = [];
    const serviceMap = new Map(services.map(s => [s.id, s]));

    // 基础服务
    pkg.services.forEach(svc => {
      const service = serviceMap.get(svc.serviceId);
      if (service) {
        const subtotal = service.priceUSD * svc.quantity;
        breakdown.push({
          type: 'base',
          serviceId: service.id,
          serviceName: service.name,
          serviceNameEn: service.nameEn,
          unitPriceUSD: service.priceUSD,
          quantity: svc.quantity,
          subtotalUSD: subtotal
        });
      }
    });

    // 支持级别服务
    if (supportConfig && supportConfig.additionalServices) {
      supportConfig.additionalServices.forEach(svc => {
        const service = serviceMap.get(svc.serviceId);
        if (service) {
          const subtotal = service.priceUSD * svc.quantity;
          breakdown.push({
            type: 'support',
            serviceId: service.id,
            serviceName: service.name,
            serviceNameEn: service.nameEn,
            unitPriceUSD: service.priceUSD,
            quantity: svc.quantity,
            subtotalUSD: subtotal
          });
        }
      });
    }

    // 应用城市系数
    totalUSD = Math.round(totalUSD * cityMultiplier);

    res.json({
      success: true,
      data: {
        packageId: pkg.id,
        packageName: pkg.name,
        packageNameEn: pkg.nameEn,
        supportLevel: supportLevel || 'basic',
        city,
        cityMultiplier,
        basePriceUSD: pkg.basePriceUSD,
        additionalPriceUSD: supportConfig ? supportConfig.additionalPriceUSD : 0,
        totalUSD,
        breakdown
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/packages
 * 创建新套餐
 */
router.post('/', async (req, res) => {
  try {
    const packages = await readPackages();
    const newPackage = {
      id: `PKG-${Date.now()}`,
      active: true,
      supportLevels: {
        basic: { additionalServices: [], additionalPriceUSD: 0 },
        full: { additionalServices: [], additionalPriceUSD: 458 },
        premium: { additionalServices: [], additionalPriceUSD: 931 }
      },
      ...req.body
    };

    packages.push(newPackage);
    await savePackages(packages);

    res.status(201).json({
      success: true,
      data: newPackage
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * PUT /api/packages/:id
 * 更新套餐
 */
router.put('/:id', async (req, res) => {
  try {
    const packages = await readPackages();
    const index = packages.findIndex(p => p.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({
        success: false,
        error: 'Package not found'
      });
    }

    packages[index] = {
      ...packages[index],
      ...req.body,
      id: packages[index].id // 保持ID不变
    };

    await savePackages(packages);

    res.json({
      success: true,
      data: packages[index]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * DELETE /api/packages/:id
 * 删除套餐
 */
router.delete('/:id', async (req, res) => {
  try {
    const packages = await readPackages();
    const index = packages.findIndex(p => p.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({
        success: false,
        error: 'Package not found'
      });
    }

    packages.splice(index, 1);
    await savePackages(packages);

    res.json({
      success: true,
      message: 'Package deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;