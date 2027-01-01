export function sampleCatalog() {
  return {
    categories: [
      {
        id: 'category-sample', key: 'sample', slug: 'sample', name: 'Nhóm mẫu',
        type: 'product', parent: '', filter: 'Nhóm mẫu', glyph: 'A', visual: 'visual-blue',
        placements: { home: true, menu: true, filter: true },
        image: 'assets/products/sample.png', image_alt: 'Ảnh mẫu',
        description: 'Danh mục giả lập dành cho kiểm thử.'
      },
      {
        id: 'category-extra', key: 'extra', slug: 'extra', name: 'Nhóm bổ sung',
        type: 'custom', type_label: 'Phân loại thử', parent: 'sample',
        placements: { home: false, menu: true, filter: true }
      }
    ],
    products: [{
      id: 'product-demo', slug: 'demo', name: 'Sản phẩm mẫu', brand: 'Demo',
      category: 'sample', categories: ['extra'], image: 'assets/products/sample.png',
      image_alt: 'Sản phẩm mẫu', description: 'Một bản ghi thuộc hai danh mục thử nghiệm.',
      specifications: [{ label: 'Phiên bản', value: 'Mẫu' }],
      seo: { title: 'Sản phẩm mẫu', description: 'Thông tin minh họa phục vụ kiểm thử.' }
    }]
  };
}
