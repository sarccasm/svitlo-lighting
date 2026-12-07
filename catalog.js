/* Edit categories and product cards here. Use a category id from the list below. */
const catalog = {
  categories: [
    { id: 'chandelier', title: 'Люстри', image: 'chandelier.webp', alt: 'Група підвісних скляних куль' },
    { id: 'pendant', title: 'Підвіси', image: 'pendant.webp', alt: 'Підвісний світильник із теплим помаранчевим світлом' },
    { id: 'wall', title: 'Бра', image: 'wall.webp', alt: 'Скляне бра в арковій ніші' },
    { id: 'floor', title: 'Торшери', image: 'floor.webp', alt: 'Торшер із плісированим абажуром біля крісла' },
  ],
  products: [
    {
      category: 'chandelier',
      title: 'Люстра на одне кільце',
      image: 'products/ring-led.webp',
      alt: 'Кільцева люстра в інтер’єрі спальні',
      description: 'LED 52 Вт, розмір 600 × 100 мм. Висота регулюється від 250 до 1500 мм. Тепле, нейтральне й холодне світло перемикаються вимикачем.',
      variants: [{ label: '', price: 5250 }],
      post: 'Dgp_zaKF7PC',
      illustrativePhoto: true,
    },
    {
      category: 'chandelier',
      title: 'Кришталева пристельова люстра',
      image: 'products/crystal-ceiling.webp',
      alt: 'Кругла кришталева люстра біля стелі',
      description: 'Кругла люстра з кришталевими елементами. У дописі показані два кольори — золото та хром.',
      variants: [
        { label: 'Ø 40 см · 68 Вт', price: 4250 },
        { label: 'Ø 50 см · 100 Вт', price: 5450 },
        { label: 'Ø 60 см · 120 Вт', price: 7650 },
      ],
      post: 'DgilBqrF-4-',
      illustrativePhoto: true,
    },
    {
      category: 'pendant',
      title: 'Кришталевий LED-підвіс',
      image: 'products/crystal-pendant.webp',
      alt: 'Кришталевий підвіс із золотою основою',
      description: 'Металева основа золотого кольору, кришталь і вбудований LED. Три режими світла — теплий, нейтральний та холодний.',
      variants: [
        { label: 'Висота 25 см', price: 2350 },
        { label: 'Висота 35 см', price: 2650 },
      ],
      post: 'Dga1nlyFz3F',
      illustrativePhoto: true,
    },
    {
      category: 'chandelier',
      title: 'Пристельова люстра в золоті або хромі',
      image: 'products/ceiling-metal.webp',
      alt: 'Декоративна пристельова люстра в інтер’єрі',
      description: 'Пристельова модель у двох кольорах — хром і золото. Потужність залежить від діаметра.',
      variants: [
        { label: 'Ø 40 см · 45 Вт', price: 5310 },
        { label: 'Ø 60 см · 70 Вт', price: 8730 },
        { label: 'Ø 80 см · 100 Вт', price: 12780 },
      ],
      post: 'DgSGpj2iAEs',
      illustrativePhoto: true,
    },
  ],
};
