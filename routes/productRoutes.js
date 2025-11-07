const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');
const upload = require('../middlewares/upload');

// Web Pages (Optional if you have views)
router.get('/products', productController.getAllProducts);
router.get('/products/add', productController.renderAddForm);
router.get('/products/edit/:id', productController.renderEditForm); 
// CRUD actions
router.post('/products', upload.array('images', 5), productController.createProduct);
router.post('/products/edit/:id', upload.array('images', 5), productController.updateProduct);
router.post('/products/delete/:id', productController.deleteProduct);

// JSON API
router.get('/api/products/:id', productController.getProductById);

module.exports = router;
