require 'test_helper'

class CartsControllerTest < ActionDispatch::IntegrationTest
  def setup
    @user = create(:user, email: 'cartuser@example.com', password: 'Password123!', password_confirmation: 'Password123!')
    @category = create(:category)
    @product = create(:product, category: @category, stock_quantity: 10, price: 500)
    @headers = { 'Content-Type' => 'application/json' }.merge(auth_header(@user))
  end

  def test_show_empty_cart
    get '/api/cart', headers: @headers

    assert_equal 200, response.status
    data = json_response
    assert_equal true, data[:success]
  end

  def test_add_item_to_cart
    post '/api/cart/items', params: {
      product_id: @product.id,
      quantity: 2
    }.to_json, headers: @headers

    assert_equal 200, response.status
    data = json_response
    assert_equal true, data[:success]
  end

  def test_add_item_with_image
    @product.update!(images: ['/images/placeholder.jpg'])

    post '/api/cart/items', params: {
      product_id: @product.id,
      quantity: 1
    }.to_json, headers: @headers

    assert_equal 200, response.status
    item = json_response[:data][:cart][:items].first
    assert_equal '/images/placeholder.jpg', item[:product][:main_image]
  end

  def test_remove_item
    @user.cart.add_item(@product, 2)

    delete '/api/cart/items', params: {
      product_id: @product.id
    }.to_json, headers: @headers

    assert_equal 200, response.status
  end
  
  def test_add_item_fails_when_stock_is_insufficient
    post '/api/cart/items', params: {
      product_id: @product.id,
      quantity: 11
    }.to_json, headers: @headers

    assert_equal 400, response.status
    assert_equal '在庫不足のため、カートに追加できませんでした。', json_response[:message]
  end

  def test_add_item_fails_when_total_with_cart_exceeds_stock
    @user.cart.add_item(@product, 8)

    post '/api/cart/items', params: {
      product_id: @product.id,
      quantity: 3
    }.to_json, headers: @headers

    assert_equal 400, response.status
    assert_equal '在庫不足のため、カートに追加できませんでした。', json_response[:message]
  end

  def test_add_item_fails_when_product_is_inactive
    @product.update!(is_active: false)

    post '/api/cart/items', params: {
      product_id: @product.id,
      quantity: 1
    }.to_json, headers: @headers

    assert_equal 400, response.status
    assert_equal '販売停止中のため、カートに追加できませんでした。', json_response[:message]
  end

  def test_add_item_fails_when_product_not_found
    post '/api/cart/items', params: {
      product_id: 0,
      quantity: 1
    }.to_json, headers: @headers

    assert_equal 404, response.status
  end

end
