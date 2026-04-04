const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');

// 数据文件路径
const servicesFilePath = path.join(__dirname, '../../data/services.json');
const packagesFilePath = path.join(__dirname, '../../data/packages.json');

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

// 保存服务数据
async function saveServices(services) {
  try {
    await fs.writeFile(servicesFilePath, JSON.stringify(services, null, 2), 'utf-8');
    return true;
  } catch (error) {
    console.error('Error saving services:', error);
    return false;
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
 * GET /api/services
 * 获取所有服务
 */
router.get('/', async (req, res) => {
  try {
    const services = await readServices();
    res.json({
      success: true,
      data: services,
      total: services.length
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/services/:id
 * 获取单个服务
 */
router.get('/:id', async (req, res) => {
  try {
    const services = await readServices();
    const service = services.find(s => s.id === req.params.id);

    if (!service) {
      return res.status(404).json({
        success: false,
        error: 'Service not found'
      });
    }

    res.json({
      success: true,
      data: service
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/services/category/:category
 * 按类别获取服务
 */
router.get('/category/:category', async (req, res) => {
  try {
    const services = await readServices();
    const filtered = services.filter(s => s.category === req.params.category);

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
 * POST /api/services
 * 创建新服务
 */
router.post('/', async (req, res) => {
  try {
    const services = await readServices();
    const newService = {
      id: `SRV-${Date.now()}`,
      active: true,
      ...req.body
    };

    services.push(newService);
    await saveServices(services);

    res.status(201).json({
      success: true,
      data: newService
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * PUT /api/services/:id
 * 更新服务
 */
router.put('/:id', async (req, res) => {
  try {
    const services = await readServices();
    const index = services.findIndex(s => s.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({
        success: false,
        error: 'Service not found'
      });
    }

    services[index] = {
      ...services[index],
      ...req.body,
      id: services[index].id // 保持ID不变
    };

    await saveServices(services);

    res.json({
      success: true,
      data: services[index]
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * DELETE /api/services/:id
 * 删除服务
 */
router.delete('/:id', async (req, res) => {
  try {
    const services = await readServices();
    const index = services.findIndex(s => s.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({
        success: false,
        error: 'Service not found'
      });
    }

    services.splice(index, 1);
    await saveServices(services);

    res.json({
      success: true,
      message: 'Service deleted successfully'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/services/calculate
 * 计算服务总价
 */
router.post('/calculate', async (req, res) => {
  try {
    const { serviceIds, quantities, city } = req.body;

    if (!serviceIds || !Array.isArray(serviceIds)) {
      return res.status(400).json({
        success: false,
        error: 'serviceIds is required'
      });
    }

    const services = await readServices();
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
    let totalUSD = 0;
    const breakdown = [];

    serviceIds.forEach((serviceId, index) => {
      const service = services.find(s => s.id === serviceId);
      if (service) {
        const quantity = quantities && quantities[index] ? quantities[index] : 1;
        const subtotal = service.priceUSD * quantity;
        const adjustedPrice = Math.round(subtotal * cityMultiplier);

        totalUSD += adjustedPrice;
        breakdown.push({
          serviceId: service.id,
          serviceName: service.name,
          serviceNameEn: service.nameEn,
          unitPriceUSD: service.priceUSD,
          quantity,
          subtotalUSD: subtotal,
          adjustedPriceUSD: adjustedPrice,
          cityMultiplier
        });
      }
    });

    res.json({
      success: true,
      data: {
        totalUSD,
        city,
        cityMultiplier,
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

module.exports = router;