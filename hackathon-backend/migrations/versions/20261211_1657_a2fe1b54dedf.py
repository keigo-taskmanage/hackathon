"""5-7 定価・未確認の印・商品名・色・好みのグループの表を足す

Revision ID: a2fe1b54dedf
Revises: a1493bbd0c0d
Create Date: 2026-12-11 16:57:00

docs/04（2026-12-11 の決定）・docs/08 の 5-7
- shoe_models: retail_price_jpy（日本の定価、NULL 可）・is_verified（書かなければ true）を足し、model_code を NULL 可にする
  - 今入っているモデル（登山 20・街歩き 36）は初期データなので、is_verified は true になる
- listings: item_name（200）・color（50）を足す（どちらも NULL 可）
- model_clusters・model_cluster_weights を作る（中身は教師なしのチャットの CSV が届いてから、別の手順ファイルで入れる）

表の形だけを変える。定価の値は次の手順ファイル（80c848b3b890）で入れる
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a2fe1b54dedf'
down_revision: Union[str, Sequence[str], None] = 'a1493bbd0c0d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # 1. shoe_models
    op.add_column('shoe_models', sa.Column('retail_price_jpy', sa.Integer(), nullable=True))
    op.add_column('shoe_models', sa.Column('is_verified', sa.Boolean(), server_default=sa.true(), nullable=False))
    op.alter_column('shoe_models', 'model_code', existing_type=sa.String(length=50), nullable=True)

    # 2. listings
    op.add_column('listings', sa.Column('item_name', sa.String(length=200), nullable=True))
    op.add_column('listings', sa.Column('color', sa.String(length=50), nullable=True))

    # 3. 好みのグループ（グループ → 重みの順に作る。重みがグループを指すため）
    op.create_table('model_clusters',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(length=50), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_table('model_cluster_weights',
    sa.Column('cluster_id', sa.Integer(), nullable=False),
    sa.Column('model_id', sa.Integer(), nullable=False),
    sa.Column('weight', sa.Numeric(precision=6, scale=4, asdecimal=False), nullable=False),
    sa.ForeignKeyConstraint(['cluster_id'], ['model_clusters.id'], ),
    sa.ForeignKeyConstraint(['model_id'], ['shoe_models.id'], ),
    sa.PrimaryKeyConstraint('cluster_id', 'model_id')
    )


def downgrade() -> None:
    """Downgrade schema."""
    # 作ったものを逆の順で消す
    # ⚠ A-37 で型番なし（NULL）のモデルを足したあとは、model_code を NOT NULL に戻せないので止まる
    op.drop_table('model_cluster_weights')
    op.drop_table('model_clusters')
    op.drop_column('listings', 'color')
    op.drop_column('listings', 'item_name')
    op.alter_column('shoe_models', 'model_code', existing_type=sa.String(length=50), nullable=False)
    op.drop_column('shoe_models', 'is_verified')
    op.drop_column('shoe_models', 'retail_price_jpy')
