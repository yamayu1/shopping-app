FactoryBot.define do
  factory :category do
    sequence(:name) { |n| "カテゴリ#{n}" }
    description { Faker::Lorem.sentence }
    sequence(:slug) { |n| "category-#{n}" }
    active { true }

    trait :inactive do
      active { false }
    end

    trait :with_products do
      after(:create) do |category|
        create_list(:product, 5, category: category)
      end
    end
  end
end
