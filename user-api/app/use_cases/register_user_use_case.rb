# ユーザー登録のユースケースクラス

class RegisterUserUseCase
  def initialize(user_params:)
    @user_params = user_params
  end

  def call
    user = User.new(@user_params)

    if user.save
      # 登録したユーザーに確認メールを送る
      user.generate_email_confirmation_token
      UserMailer.email_confirmation(user).deliver_now
      { success: true, user: user }
    else
      { success: false, errors: user.errors.full_messages }
    end
  end
end
